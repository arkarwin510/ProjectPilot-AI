# Initial GitHub Issues & Task Breakdown

> **Target Repository:** `https://github.com/arkarwin510/ProjectPilot-AI`  
> **Usage:** Ready-to-create milestone issues once Phase 0 documentation is approved. Suggested labels: `phase-0..6`, `area:api`, `area:web`, `area:mobile`, `area:db`, `area:ai`, `area:infra`, `area:security`, `type:feature`, `type:test`, `type:docs`.

---

## Milestone 0 — Phase 0: Discovery & Planning Review

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#001` | Review & approve Phase 0 docs and answer discovery questions | `phase-0`, `type:docs` | Open questions in `01-existing-codebase-assessment.md` resolved; ADRs accepted or amended |
| `#002` | Import/audit external AI Business Workflow Agent (if applicable) | `phase-0`, `area:ai` | Reusable assets mapped into `apps/api/src/ai/` or confirmed greenfield |

---

## Milestone 1 — Phase 1: Foundation

| ID | Title | Labels | Depends On | Key Acceptance Criteria |
|---|---|---|---|---|
| `#101` | Bootstrap monorepo (`apps/api`, `apps/web`, `packages/shared-types`) | `phase-1`, `area:infra` | `#001` | Strict TS, ESLint (`no-cycle`), Prettier, `.env.example`, `LICENSE`, `CONTRIBUTING.md`, base `README.md` |
| `#102` | Configure Docker Compose (`pgvector/pgvector:pg16`, Mailpit) & Dockerfiles | `phase-1`, `area:infra`, `area:db` | `#101` | One-command local startup; healthchecks passing |
| `#103` | Set up Prisma schema (Identity, Orgs, Memberships, Invites, Teams, Audit, Outbox) + RLS migration | `phase-1`, `area:db`, `area:security` | `#102` | Clean migration from scratch; non-superuser app role; RLS enabled on tenant tables |
| `#104` | Build NestJS `common/` & `database/` modules (Pino, filters, validation, Swagger, health probes) | `phase-1`, `area:api` | `#103` | `/health/live`, `/health/ready`, `/api/docs`, correlation ID error envelope |
| `#105` | Implement `auth/` & `users/` (register, login, rotating refresh cookie, sessions, password reset) | `phase-1`, `area:api`, `area:security` | `#104` | Reuse detection revokes session family; Mailpit delivers reset email; unit + integration tests pass |
| `#106` | Implement `organizations/`, `memberships/` & invitations | `phase-1`, `area:api`, `area:security` | `#105` | Org creation txn; single-use hashed invites; last-admin protection; switch org |
| `#107` | Implement two-level RBAC guards & `audit-logs/` module | `phase-1`, `area:api`, `area:security` | `#106` | 6 roles + permission matrix enforced server-side; immutable audit entries; cross-tenant 404 suite |
| `#108` | Scaffold Angular standalone shell, theme (light/dark), auth interceptors & responsive nav | `phase-1`, `area:web` | `#104` | Login/Register/Forgot/Accept Invite/Onboarding/Overview empty state/Settings shell; single-flight token refresh |
| `#109` | Build Settings UI (Profile, Sessions, Org Settings, Members, Invites, Audit Logs) | `phase-1`, `area:web` | `#106`, `#108` | Form validation, destructive confirmations, loading/empty/error states |
| `#110` | Set up GitHub Actions CI + Playwright E2E-1, E2E-2 & tenant isolation checks | `phase-1`, `area:infra`, `type:test` | `#107`, `#109` | CI green on lint, typecheck, Jest integration (real pgvector DB), Angular build & E2E-1/2 |

---

## Milestone 2 — Phase 2: Core Project Management

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#201` | Add DB migrations for Projects, Members, Teams, Milestones, Deliverables, Tasks, Labels, Dependencies, Comments, Notifications, Activity | `phase-2`, `area:db` | Composite FKs + RLS + sequential `task_key` + GIN search index |
| `#202` | Implement `projects/`, `teams/` & `milestones/` APIs + lifecycle & health calc | `phase-2`, `area:api` | Validated status transitions; live `On Track/At Risk/Critical` formula |
| `#203` | Implement `tasks/`, `labels/` & `dependencies/` APIs + DAG cycle check & optimistic locking | `phase-2`, `area:api` | Subtasks (max depth 2), multi-assignees, cycle path on 409, version conflict check |
| `#204` | Implement `comments/` (`@mentions`), `notifications/` & activity feeds | `phase-2`, `area:api` | Mention parsing creates notification; viewer `isInternal` filtering |
| `#205` | Implement live `/reports/overview` endpoint & idempotent demo seed (`prisma/seed.ts`) | `phase-2`, `area:api`, `area:db` | Zero hardcoded KPIs; seed creates realistic multi-org, multi-role demo data |
| `#206` | Build Angular Projects directory, Project wizard, Overview, Teams & Milestones UI | `phase-2`, `area:web` | Full CRUD, filters, pagination, health badges |
| `#207` | Build Kanban Board (CDK DnD + keyboard menu), List View, Task Detail Drawer & My Tasks | `phase-2`, `area:web` | Optimistic rollback, subtasks, deps, comments, notifications bell |
| `#208` | Add Phase 2 unit/integration tests + Playwright E2E-3 & E2E-4 | `phase-2`, `type:test` | Cycle tests, RBAC matrix, E2E-3 & E2E-4 green |

---

## Milestone 3 — Phase 3: Agile, Timeline & Reporting

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#301` | Add DB migrations for Epics, User Stories, Sprints, SprintTasks & SprintSnapshots | `phase-3`, `area:db` | Partial unique active sprint index; historical outcome preservation |
| `#302` | Implement `epics/` & `sprints/` APIs (backlog, start/complete carryover, retro, velocity, burndown) | `phase-3`, `area:api` | Atomic sprint completion txn; daily snapshot cron/hook |
| `#303` | Implement Timeline conflict detection, reschedule preview/apply & Workload API | `phase-3`, `area:api` | Dependency date conflicts surfaced; capacity vs allocated hours |
| `#304` | Implement `reports/` module (summary, sprints, workload, CSV/Markdown export) | `phase-3`, `area:api` | Viewer strips internal/budget fields; CSV/MD downloads match DB |
| `#305` | Build Angular Backlog, Epics, Sprints board, Burndown/Velocity charts & Retro UI | `phase-3`, `area:web` | Drag backlog → sprint; completion carryover dialog |
| `#306` | Build Portfolio Roadmap, Gantt-style Timeline, Teams Workload & Reports pages | `phase-3`, `area:web` | Dependency arrows, conflict warnings, export triggers |
| `#307` | Add Phase 3 math/integration tests + Playwright E2E-5 & E2E-8 | `phase-3`, `type:test` | Verified burndown/velocity/workload accuracy; E2E-5 & E2E-8 green |

---

## Milestone 4 — Phase 4: AI Project Manager

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#401` | Add DB migrations for `ai_plan_drafts`, `ai_conversations`, `ai_messages`, `ai_tool_executions` | `phase-4`, `area:db`, `area:ai` | Unique `(org, idempotency_key)` constraints + RLS |
| `#402` | Build `LLMProvider` abstraction + Gemini & OpenAI adapters + timeout/retry/cost telemetry | `phase-4`, `area:ai` | Runtime vendor swap via config; zero vendor SDK imports outside `providers/` |
| `#403` | Build Zod schemas, repair loop, quota guardrails & prompt sanitizer | `phase-4`, `area:ai`, `area:security` | Max 1 repair retry; rate/monthly token caps; untrusted delimiter wrapper |
| `#404` | Implement Project Plan Generation (`draft → edit → idempotent transactional approve`) | `phase-4`, `area:ai`, `area:api` | Cycle check on AI deps; single txn creates full project tree |
| `#405` | Implement Task Generation & Evidence-Grounded Risk Analysis | `phase-4`, `area:ai`, `area:api` | Hallucination guard strips ungrounded refs; batch task commit |
| `#406` | Implement AI Assistant read tools + controlled write tools w/ human approval gate | `phase-4`, `area:ai`, `area:security` | Max 4 tool hops; RBAC re-verified on approve; immutable execution audit |
| `#407` | Build Angular AI Assistant workspace, contextual side-panel, Plan Draft editor, Approval cards & AI Logs UI | `phase-4`, `area:web`, `area:ai` | Editable draft tree, diff approval cards, graceful outage banner |
| `#408` | Build AI evaluation suite + Playwright E2E-6, E2E-7 & E2E-9 | `phase-4`, `area:ai`, `type:test` | Injection, hallucination, 429/timeout, duplicate action, cross-tenant AI checks pass |

---

## Milestone 5 — Phase 5: RAG, Budgets & Advanced Collaboration

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#501` | Add DB migrations for `project_documents`, `document_embeddings` (`pgvector` HNSW + GIN), `project_budgets`, `budget_line_items`, `time_entries`, `discussions`, `meeting_notes`, `decisions`, `action_items`, `attachments` | `phase-5`, `area:db` | Composite indexes, RLS, zero orphan vector cascade |
| `#502` | Implement `attachments/` StorageProvider (Local Disk + GCS adapter) & document validation | `phase-5`, `area:api`, `area:security` | Magic-byte check, size limits, authorized streamed downloads |
| `#503` | Implement RAG pipeline (extract, chunk, embed via outbox worker, hybrid search, citations) | `phase-5`, `area:ai` | Cross-tenant vector isolation; re-index & delete cleanup; citations UI |
| `#504` | Implement `time-tracking/` & `budgets/` APIs + cost rate protection + variance alerts | `phase-5`, `area:api` | Estimated vs actual clearly separated; snapshot rate frozen |
| `#505` | Implement Discussions, Meeting Notes, Decisions, Action Item → Task promotion & PDF exports | `phase-5`, `area:api`, `area:web` | One-click promotion; printable/PDF report view; notification prefs |
| `#506` | Build Angular Documents/RAG, Budget/Time Entries, Discussions & Meeting Notes UI | `phase-5`, `area:web` | Threshold warnings, indexing status badges, excerpt citation drawer |
| `#507` | Add RAG isolation, budget math & orphan-vector cleanup tests | `phase-5`, `type:test`, `area:ai` | All Phase 5 integration tests green |

---

## Milestone 6 — Phase 6: Flutter Mobile & Production Deployment

| ID | Title | Labels | Key Acceptance Criteria |
|---|---|---|---|
| `#601` | Bootstrap Flutter app (`apps/mobile`) with secure token storage & `/api/v1` client | `phase-6`, `area:mobile` | Login, org switch, refresh rotation |
| `#602` | Build mobile Overview, My Tasks, Task Detail/Comments, Notifications & AI Assistant screens | `phase-6`, `area:mobile` | Includes human-in-the-loop AI approval cards |
| `#603` | Integrate FCM push notifications for mentions, assignments & AI approvals | `phase-6`, `area:mobile`, `area:api` | Opt-in device token registration & clean unregister on logout |
| `#604` | Provision GCP Cloud Run, Cloud SQL (`pgvector`), GCS, Secret Manager & deploy workflow | `phase-6`, `area:infra` | Automated staging/prod deploy, daily backups + PITR, monitoring alerts |
| `#605` | Run production-readiness security/load audit & finalize portfolio README, screenshots & demo video guide | `phase-6`, `type:docs`, `area:security` | Documented setup, ERD, API, AI docs, demo credentials (if public) & limitations |
