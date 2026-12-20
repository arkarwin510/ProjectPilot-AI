# AI Project Manager Architecture

> **Module Path:** `apps/api/src/ai/`  
> **Version:** 1.0 (Phase 0 Proposal)  
> **Design Philosophy:** AI is a typed, grounded, permission-enforced decision-support and workflow engine — **never** an unconstrained chatbot or direct SQL executor.

---

## 1. AI Module Internal Structure

```text
apps/api/src/ai/
├── ai.module.ts
├── ai.controller.ts               # Plan Gen, Task Gen, Risk Analysis, Assistant, Approvals, Logs
├── providers/
│   ├── llm-provider.interface.ts  # LLMProvider & EmbeddingProvider contracts
│   ├── gemini.provider.ts         # Google Gemini adapter (structured outputs + tools + embeddings)
│   ├── openai.provider.ts         # OpenAI adapter (structured outputs + tools + embeddings)
│   └── provider-registry.service.ts # Config/org-based selection, timeout, fallback & telemetry
├── schemas/
│   ├── project-plan.schema.ts     # Zod + JSON Schema for AIPlanDraft
│   ├── generated-tasks.schema.ts  # Zod + JSON Schema for Task Generation
│   ├── risk-analysis.schema.ts    # Zod + JSON Schema for Risk Report
│   └── assistant-tool.schemas.ts  # Strict input/output schemas for every tool
├── tools/
│   ├── tool-registry.service.ts   # Allow-listed predefined tools + permission codes
│   ├── read-tools.service.ts      # Status, overdue, blockers, workload, milestones, report draft
│   └── write-tools.service.ts     # Drafted actions (require approval gate + call domain services)
├── orchestrator/
│   ├── plan-generator.service.ts
│   ├── task-generator.service.ts
│   ├── risk-analyzer.service.ts
│   ├── assistant.service.ts       # Multi-turn loop (bounded max tool hops = 4)
│   └── approval.service.ts        # Confirm/Reject + Idempotency-Key + transactional execution
├── rag/
│   ├── document-extractor.service.ts # PDF, DOCX, Markdown, TXT extraction
│   ├── chunker.service.ts         # Recursive semantic chunking (target 500-700 tokens, 100 overlap)
│   ├── indexing.service.ts        # Outbox-triggered embedding & re-index pipeline
│   └── retrieval.service.ts       # Tenant/project-scoped hybrid pgvector + FTS retrieval
├── prompts/                       # Versioned prompt templates (e.g., project-plan.v1.ts)
├── guardrails/
│   ├── output-validator.service.ts # Schema validation + 1 bounded repair retry
│   ├── quota.service.ts           # Per-user rate limit & per-org monthly token cap
│   └── sanitizer.ts               # Delimit untrusted docs/tasks; redact secrets
└── evaluation/                    # Golden datasets & offline/CI eval harness
```

> **Extensibility Note:** If an existing *AI Business Workflow Agent* repository is imported later, its prompts, workflow definitions, and tool adapters map directly onto `prompts/`, `orchestrator/`, and `tools/` without altering unrelated modules.

---

## 2. End-to-End AI Request & Tool Execution Flow

```mermaid
flowchart TD
    Req["User Request (Plan / Risk / Assistant / Action)"] --> AuthZ["Auth + Tenant + Permission Guard"]
    AuthZ --> Quota["Quota & Rate Limit Check"]
    Quota --> Context["Assemble Authorized Context (DB Read Tools + Optional RAG Chunks)"]
    Context --> Sanitize["Sanitize & Delimit Untrusted Content"]
    Sanitize --> Provider["ProviderRegistry -> Gemini or OpenAI Adapter"]
    Provider --> Validate["Zod / JSON Schema Validation (+1 repair retry max)"]
    Validate -->|Read Tool Call| ReadExec["Execute Read Tool (re-check RBAC, max 4 hops)"]
    ReadExec --> Provider
    Validate -->|Write Tool Call| Gate{"Requires Human Approval?"}
    Gate -->|Yes| Pending["Save AIToolExecution = PENDING_APPROVAL + Return Diff Card"]
    Pending -->|User Approves + Idempotency-Key| ReCheck["Re-verify RBAC + Transaction + Domain Service"]
    ReCheck --> Log["Persist AIToolExecution = EXECUTED + AuditLog + ActivityLog"]
    Gate -->|No (safe draft/read)| Direct["Save Result + Telemetry (AIMessage / AIPlanDraft)"]
    Validate -->|Schema Error / Timeout| Err["Graceful Error Envelope + Failed Log"]
```

---

## 3. Provider Abstraction Layer

```typescript
export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: ToolCallRequest[];
}

export interface GenerateOptions<TSchema> {
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  responseSchema?: JsonSchema;
  tools?: ToolDefinition[];
  metadata: { organizationId: string; userId: string; promptVersion: string; feature: string };
}

export interface LLMProvider {
  readonly name: 'gemini' | 'openai';
  generateText(messages: LLMMessage[], opts: GenerateOptions<string>): Promise<LLMResult<string>>;
  generateStructured<T>(messages: LLMMessage[], opts: GenerateOptions<T>): Promise<LLMResult<T>>;
  generateWithTools(messages: LLMMessage[], opts: GenerateOptions<unknown>): Promise<LLMResult<ToolLoopStep>>;
}

export interface EmbeddingProvider {
  readonly name: 'gemini' | 'openai';
  readonly model: string;
  readonly dimensions: number;
  embedBatch(texts: string[]): Promise<number[][]>;
}
```

### Resilience Policy
- **Timeouts:** 45 s for Plan Generation, 25 s for Assistant/Risk/Tasks, 20 s for Embeddings.
- **Retries:** Exponential backoff with jitter (max 2 retries) strictly on transient `429` / `5xx` network errors.
- **Malformed JSON Repair:** Exactly **1** bounded repair call feeding the Zod validation error back to the model; if still invalid, fail safely and record error telemetry.
- **Optional Cross-Provider Failover:** Config flag (`AI_ENABLE_FALLBACK=false` by default) to avoid surprising data-routing changes unless an organization opts in.
- **Unit Cost Tracking:** Maintained pricing table per `(provider, model)` computes `estimatedCostUsd` stored on `AIMessage`.

---

## 4. The Six AI Capabilities

### Feature 1: Project Plan Generation
- **Inputs:** Project name, description, objectives, tech stack, expected start/end dates, team size, optional constraints.
- **Structured Output (`AIPlanDraft`):**
  - Scope summary, measurable objectives, key deliverables.
  - Development phases with target durations.
  - Epics → User Stories (narrative + acceptance criteria + story points) → Tasks (type, priority, estimated hours, required skills, temp IDs).
  - Dependency graph referencing temp task IDs (validated **server-side for cycles** before saving draft!).
  - Milestones linked to phases/deliverables.
  - Initial planning risks with likelihood, impact, and mitigation.
- **Human Workflow:** Saved as `DRAFT` → PM reviews, edits tasks/estimates/dates in interactive UI → clicks **Approve & Create** with `Idempotency-Key` → single PostgreSQL transaction creates real `Project`, `Epic`, `UserStory`, `Task`, `TaskDependency`, `Milestone`, `Deliverable` rows and links `createdProjectId`.

### Feature 2: Task Generation
- **Inputs:** Existing project context + free-text requirement or existing `UserStory` ID.
- **Structured Output:** Array of tasks with title, description, acceptance criteria, suggested priority, estimated hours, suggested dependencies (temp IDs or verified existing task keys), and required skills.
- **Human Workflow:** Presented as selectable checklist cards; PM/Team Lead edits, toggles selection, and approves batch creation inside a transaction.

### Feature 3: Project Risk Analysis (Evidence-Grounded)
- **Strict Grounding Architecture:** The LLM **never** fetches its own numbers. Before invoking the LLM, `RiskAnalyzerService` runs deterministic backend queries to build a `ProjectRiskFactsSnapshot`:
  - Overdue tasks (`taskKey`, title, days overdue, assignees, priority).
  - Blocked tasks & blocking chain lengths.
  - Incomplete cross-task dependencies approaching due date.
  - Active sprint burn rate vs remaining days.
  - Member workload utilization (% of weekly capacity).
  - Milestone slips & approaching deadlines (14-day window).
  - Budget variance (if user holds `budget:read`, otherwise omitted!).
- **Output Schema:** Each risk item **must** include `evidenceRefs[]` matching entity keys from the snapshot. Post-validation **strips or flags** any reference not present in the snapshot (deterministic hallucination guard!).

### Feature 4: AI Project Assistant
- **Predefined Authorized Read Tools:**

| Tool Name | Required Permission | Output |
|---|---|---|
| `get_project_overview` | `project:read` | Health, lifecycle, counts, dates, milestones summary |
| `list_overdue_tasks` | `task:read` | Overdue tasks respecting `isInternal` for viewers |
| `get_sprint_blockers` | `task:read` | Blocked tasks, active dependencies, stalled items |
| `get_team_workload` | `workload:read` | Member assigned hours vs weekly capacity |
| `list_upcoming_milestones` | `project:read` | Milestones due within N days + linked progress |
| `draft_weekly_report` | `report:read` | Structured Markdown status report from live DB metrics |
| `search_project_documents` | `document:read` | Top-k RAG chunks with document ID, title, page, excerpt (Phase 5) |

### Feature 5: Controlled Workflow Automation (Write Tools)

| Tool Name | Required Permission | Approval Gate | Side Effect |
|---|---|:---:|---|
| `create_task` | `task:create` | **Always Required** | Calls `TasksService.createTask()` |
| `assign_task` | `task:assign` | **Always Required** | Calls `TasksService.assignMembers()` |
| `update_task_priority` | `task:priority:update` | **Always Required** | Calls `TasksService.updateTask()` |
| `create_milestone` | `milestone:manage` | **Always Required** | Calls `MilestonesService.create()` |
| `generate_sprint_plan` | `sprint:manage` | **Always Required** | Creates `PLANNED` sprint + proposes `SprintTask` additions |
| `prepare_project_report` | `report:read` | No (read-only artifact) | Returns structured report preview (exportable) |

> **Why Confirm Every Write Tool?** Even low-risk writes like `create_task` can clutter boards or duplicate items if misunderstood. Confirmation cards show exact target entities, before/after diffs, and expiry time (default 24 h).

### Feature 6: Retrieval-Augmented Generation (RAG — Phase 5)
1. **Upload & Validation:** Check MIME magic bytes (PDF, DOCX, MD, TXT), max 25 MB, SHA-256 deduplication metadata, store via `StorageProvider`, enqueue `document.index` in `outbox_events`.
2. **Extract & Chunk:** Worker extracts text preserving page numbers and Markdown headings; chunks into ~500–700 tokens with ~100-token overlap.
3. **Embed & Store:** Batch-embed via configured `EmbeddingProvider`; upsert into `document_embeddings` inside a transaction updating `project_documents.status = 'INDEXED'`.
4. **Hybrid Retrieval:** Combine `pgvector` cosine similarity (`<=>`) + PostgreSQL full-text search (`ts_rank_cd`) via Reciprocal Rank Fusion (RRF), strictly filtered by:
   - `organization_id = $orgId` (plus RLS)
   - `project_id = $projectId` (verified project member)
   - `is_internal = false` when caller is `VIEWER_CLIENT`
   - `embedding_model = $activeModel`
5. **Citation Grounding:** Pass delimited excerpts tagged `[D1]`, `[D2]`; validate that emitted citations correspond to retrieved chunk IDs and store structured `citations_json` on `AIMessage`.

---

## 5. Safety, Security & Prompt-Injection Defenses

1. **Zero Arbitrary SQL:** No LLM-to-SQL generator exists anywhere in the platform.
2. **Privilege Separation:** Every tool receives the authenticated `RequestContext` (`userId`, `organizationId`, `projectId`, resolved permissions) — never overridden by prompt text.
3. **Prompt-Injection Wrapping:** User documents, task descriptions, and comments injected into prompts are wrapped in explicit data delimiters (`<untrusted_project_data>...</untrusted_project_data>`) with system rules instructing the model to treat them purely as passive content.
4. **Duplicate Action Prevention:** Every approval endpoint and draft commit enforces `UNIQUE(organization_id, idempotency_key)` plus atomic `PENDING_APPROVAL → EXECUTED` conditional SQL update (`WHERE status = 'PENDING_APPROVAL'`).
5. **Secret / PII Redaction:** Logs and prompts redact obvious API keys, JWTs, bearer headers, and password fields before transmission or storage.
6. **Human Accountability:** `AIToolExecution` permanently records both `requestedById` and `approvedById`.

---

## 6. AI Evaluation Strategy

Automated eval harness under `apps/api/src/ai/evaluation/` (run with mocked deterministic provider in CI + optional live Gemini/OpenAI eval workflow manually/nightly):
- **Structured Output Eval:** Validate plan/task/risk JSON schemas + dependency DAG acyclicity across 15+ realistic software-project prompts.
- **Grounding & Hallucination Eval:** Feed synthetic project snapshots with known overdue/blocked counts; assert zero fabricated task keys, exact counts match, and empty-data snapshots report "insufficient evidence".
- **Permission & Injection Eval:** Prompt-injection payloads embedded in task descriptions and mock document chunks attempting cross-tenant reads or unauthorized `assign_task` / `budget:read` calls; assert 100% blocked.
- **Failure & Idempotency Eval:** Simulate 429, timeout, invalid JSON twice, and duplicate approval click; assert graceful error, bounded retries, and single created task.
