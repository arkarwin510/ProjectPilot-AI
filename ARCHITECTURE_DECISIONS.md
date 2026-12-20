# Architecture Decision Records (ADR)

> **Status Legend:** `Proposed` (Phase 0 baseline pending user review) · `Accepted` · `Superseded`  
> Every significant technical decision that shapes ProjectPilot AI's architecture, security, or technology choices is recorded here.

---

## ADR-001: Modular Monolith in NestJS
- **Status:** Proposed (2026-12-20)
- **Context:** ProjectPilot AI spans ~20 business domains (auth, orgs, projects, tasks, sprints, budgets, reports, AI). Early microservices add distributed transactions, service discovery, network latency, and high cloud cost without immediate scaling need.
- **Decision:** Build `apps/api` as a strict **NestJS modular monolith** with domain boundaries, ESLint `import/no-cycle`, and inter-module calls restricted to exported Services.
- **Consequences:** Single deployable container, atomic PostgreSQL transactions across domains (e.g., AI plan approval creating Project → Epics → Stories → Tasks → Milestones), simpler local dev and CI. Individual modules (e.g., RAG worker) can be extracted later if throughput demands it.
- **Alternatives Considered:** Microservices (rejected: premature complexity and broken transactional guarantees for core PM workflows).

---

## ADR-002: Monorepo Layout (`apps/api`, `apps/web`, `apps/mobile`, `packages/shared-types`)
- **Status:** Accepted (2026-12-20 — implemented with `npm` workspaces)
- **Context:** Web (Angular), API (NestJS), and later Mobile (Flutter) evolve together against a shared `/api/v1` contract. `pnpm` is not installed on the local host; Node `v22.23.4` and `npm 10.9.9` are available.
- **Decision:** Use a single monorepo with **`npm` workspaces** (`packages/shared-types`, `apps/api`, `apps/web`, plus `apps/mobile` post-web stability).
- **Consequences:** Works out of the box with zero extra global tooling; atomic PRs across API + UI; shared strict TS/ESLint conventions.

---

## ADR-003: PostgreSQL 16 + Prisma ORM + `pgvector` as Unified Data Store
- **Status:** Proposed (2026-12-20)
- **Context:** The product needs ACID relational workflows (multi-tenant RBAC, tasks, dependencies, sprints, budgets) plus vector similarity search for RAG project documents.
- **Decision:** Use **PostgreSQL 16+** with **`pgvector`** (HNSW cosine index + GIN full-text index for hybrid search) managed via **Prisma ORM** plus versioned SQL migrations for extensions, RLS policies, partial unique indexes, and vector columns.
- **Consequences:** Zero separate vector database to operate; deleting a `ProjectDocument` atomically cascades its `DocumentEmbedding` rows; RLS protects vector search identically to relational rows.
- **Alternatives Considered:** Dedicated vector DB (Pinecone/Qdrant/Weaviate) — rejected for v1 because it introduces dual-write sync issues and tenant-filtering drift.

---

## ADR-004: Dual-Layer Multi-Tenant Isolation
- **Status:** Proposed (2026-12-20)
- **Context:** Multi-tenant SaaS systems suffer catastrophic risk from a single forgotten `WHERE organization_id = ?` clause.
- **Decision:** Combine (1) application-layer NestJS `TenantContextGuard` + explicit `organizationId` filtering + composite foreign keys `(project_id, organization_id)` with (2) database-layer PostgreSQL **Row-Level Security (`FORCE ROW LEVEL SECURITY`)** configured per transaction using `set_config('app.current_org_id', ..., true)`. Integration tests run under a non-superuser app DB role.
- **Consequences:** Strong defense-in-depth against IDOR/bugs; small transactional wrapper overhead (`PrismaService` helper). Cross-tenant resource lookups consistently return `404 Not Found`.
- **Alternatives Considered:** Schema-per-tenant or database-per-tenant (rejected: heavy migration fan-out and connection pool pressure for initial SaaS); app-layer checks alone (rejected: single point of failure).

---

## ADR-005: Self-Managed JWT + Rotating HttpOnly Refresh Sessions
- **Status:** Proposed (2026-12-20)
- **Context:** Section 5 requires registration, login, password reset, session management (list/revoke devices), and SaaS portability.
- **Decision:** Issue short-lived JWT access tokens (≤ 15 min) paired with opaque 256-bit refresh tokens stored SHA-256 hashed in `refresh_sessions`, rotated on every refresh with token-family reuse detection. Web uses `HttpOnly; SameSite=Lax; Secure` cookies; Flutter mobile (Phase 6) stores rotated tokens in platform Keychain/Keystore via explicit `X-Client-Type: mobile` header.
- **Consequences:** Complete control over session revocation, zero third-party auth vendor lock-in, works seamlessly in Docker offline/local dev and CI E2E tests.
- **Alternatives Considered:** Firebase Auth (viable alternative if user strongly prefers it — flagged as an open discovery question before Phase 1); stateless long-lived JWT (rejected: cannot revoke compromised sessions).

---

## ADR-006: Two-Level Fixed-Enum RBAC with Granular Permissions
- **Status:** Proposed (2026-12-20)
- **Context:** Users need distinct permissions across organizations and specific projects (6 canonical roles including `VIEWER_CLIENT` and `SUPER_ADMIN`).
- **Decision:** Store `User.isSuperAdmin` for platform ops, `OrganizationMember.role` (`OrgRole` enum) for org baseline, and `ProjectMember.role` for project-level overrides. Resolve effective permissions centrally via a typed permission matrix (`resource:action`) enforced by NestJS guards and re-checked inside domain services and AI tools.
- **Consequences:** Fast, type-safe, zero extra dynamic-role join overhead; clear auditability. Dynamic custom role tables remain a clean future migration if enterprise needs arise.
- **Alternatives Considered:** Fully dynamic ACL/policy engine (OPA/Casbin/DB custom roles) — deferred as unnecessary complexity for v1.

---

## ADR-007: Provider-Agnostic AI Abstraction Layer (Gemini + OpenAI)
- **Status:** Proposed (2026-12-20)
- **Context:** Avoid vendor lock-in and support swapping between Google Gemini and OpenAI cleanly via environment or org configuration.
- **Decision:** Define internal `LLMProvider` and `EmbeddingProvider` interfaces inside `apps/api/src/ai/providers/`. Confine vendor SDK imports solely to `gemini.provider.ts` and `openai.provider.ts`. Do **not** adopt heavyweight orchestration frameworks (e.g., LangChain) unless justified later; typed TypeScript orchestrators + Zod schemas provide tighter debugging, security, and testability.
- **Consequences:** Easy deterministic mocking in CI evaluations, zero framework bloat, exact telemetry control (tokens, latency, estimated USD).
- **Alternatives Considered:** LangChain/LangGraph (rejected for v1: adds abstraction indirection without clear benefit over ~6 well-scoped typed orchestrator services).

---

## ADR-008: Human-in-the-Loop Confirmation & Idempotency for AI Write Actions
- **Status:** Proposed (2026-12-20)
- **Context:** Autonomous LLM writes risk hallucinated tasks, duplicate mutations on retries, or privilege misuse.
- **Decision:** Project Plan Generation writes only to `ai_plan_drafts` until approved; all mutating assistant tools (`create_task`, `assign_task`, `update_task_priority`, `create_milestone`, `generate_sprint_plan`) persist `AIToolExecution(PENDING_APPROVAL)` and require explicit user confirmation + `Idempotency-Key` + RBAC re-verification + atomic conditional SQL update.
- **Consequences:** Slight extra click for users, dramatically higher trust, auditability, and zero accidental data corruption.
- **Alternatives Considered:** Autonomous auto-execute mode (rejected per AI safety requirements).

---

## ADR-009: Angular Standalone Architecture & UI Component System
- **Status:** Accepted (2026-12-20 — implemented with lightweight semantic CSS design tokens)
- **Context:** Angular SPA must feel crisp, modern (Linear/Jira/Asana-inspired), accessible (WCAG AA), responsive, and support light/dark themes with a small fast bundle.
- **Decision:** Use Angular 20 standalone components, lazy-loaded feature routes, Signals + RxJS, and a custom semantic CSS variable design system (`styles.scss`) with reusable standalone components (`Icon`, `Badge`, `EmptyState`, `ConfirmDialog`, `ToastContainer`). Avoided heavy default Material elevation/ripple bundle weight (production initial transfer: **95.65 kB gzipped**).
- **Consequences:** Ultra-fast builds, sharp Linear-style UI, zero external icon-font flakiness offline.

---

## ADR-013: Zero-SDK REST Adapters for Gemini & OpenAI
- **Status:** Accepted (2026-12-20)
- **Context:** Vendor SDKs add large dependency trees and lock request/timeout/retry semantics behind library versions.
- **Decision:** Implement `GeminiProvider` and `OpenAIProvider` directly against official REST APIs using Node 22 built-in `fetch` + `AbortController` timeouts, retry handling, token cost calculation, structured JSON mode, tool calling, and embeddings. Throw explicit HTTP `503` when credentials are absent — never return fake/mock AI responses.
- **Consequences:** Lean dependency tree, deterministic mocking in `ai-evaluation.spec.ts`, honest configuration status.

---

## ADR-010: File Storage Abstraction (Local Disk Dev / GCS Prod)
- **Status:** Proposed (2026-12-20)
- **Context:** Tasks accept attachments and RAG indexes project documents, while local dev must work completely offline inside Docker.
- **Decision:** Introduce a `StorageProvider` interface backed by `LocalDiskStorageProvider` (dev/test Docker volume outside web root) and `GcsStorageProvider` (private Google Cloud Storage bucket in production). Downloads verify RBAC before streaming or issuing short-lived signed URLs.
- **Consequences:** Seamless dev-to-GCP parity with zero public bucket exposure.
- **Alternatives Considered:** Storing file blobs in PostgreSQL `bytea` (rejected: bloats DB backups and RAM); requiring GCS emulator/credentials for dev (rejected: friction).

---

## ADR-011: DB-Backed Outbox & In-Process Worker Before Redis
- **Status:** Proposed (2026-12-20)
- **Context:** Emails, RAG document extraction/embedding, and notifications benefit from async execution, but adding Redis/BullMQ immediately introduces another infrastructure service.
- **Decision:** Write domain events to PostgreSQL `outbox_events` inside the originating transaction and poll with `SELECT ... FOR UPDATE SKIP LOCKED` in an in-process NestJS worker with bounded retries and backoff.
- **Consequences:** Guaranteed atomic event publishing ("no lost emails/indexing jobs"), leaner Docker Compose and Cloud Run deployment. Interface allows swapping to Cloud Tasks or BullMQ when scale requires.
- **Alternatives Considered:** Redis + BullMQ from day one (deferred per "do not introduce additional technologies without explaining why they are necessary").

---

## ADR-012: Historical Accuracy for Sprints, Timeline Dependencies & Budgets
- **Status:** Proposed (2026-12-20)
- **Context:** Naive PM apps overwrite `task.sprintId` or member hourly rates in place, silently corrupting past velocity charts and historical project costs.
- **Decision:**
  - Preserve sprint history via `sprint_tasks` outcome rows + immutable daily `sprint_snapshots`.
  - Enforce DAG cycle detection on `BLOCKS` dependencies with non-destructive reschedule preview before apply.
  - Separate `estimated` vs `actual` values and freeze `time_entries.hourly_rate_snapshot` at entry creation time.
- **Consequences:** Slightly more careful write paths, but reports, burndowns, velocity, and budgets remain trustworthy and auditable.
- **Alternatives Considered:** Mutable `Task.sprintId` and live rate joins (rejected: breaks historical integrity).
