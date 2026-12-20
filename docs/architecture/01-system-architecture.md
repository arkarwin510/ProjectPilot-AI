# System Architecture — ProjectPilot AI

> **Architecture Style:** Modular Monolith (NestJS + Angular + PostgreSQL/`pgvector`)  
> **Version:** 1.0 (Phase 0 Proposal)

---

## 1. High-Level System Context

```mermaid
flowchart LR
    subgraph Clients["Client Applications"]
        Web["Angular Web App (SPA)"]
        Mobile["Flutter Mobile App (Phase 6)"]
    end

    subgraph Platform["ProjectPilot AI Backend (Cloud Run / Docker)"]
        API["NestJS Modular Monolith API (/api/v1)"]
        Worker["In-Process Outbox Worker (Docs/RAG/Emails)"]
    end

    subgraph Data["Data & Storage"]
        PG["PostgreSQL 16 + pgvector (RLS Enabled)"]
        Storage["Object Storage (Local FS Dev / GCS Prod)"]
    end

    subgraph External["External Services"]
        Gemini["Google Gemini API"]
        OpenAI["OpenAI API"]
        SMTP["SMTP / Email Provider (Mailpit Dev)"]
        FCM["Firebase Cloud Messaging (Phase 6)"]
    end

    Web -->|HTTPS REST + HttpOnly Cookie| API
    Mobile -->|HTTPS REST + Bearer/Refresh| API
    API -->|Prisma + RLS| PG
    Worker -->|Poll outbox_events| PG
    API -->|Read/Write Files| Storage
    Worker -->|Extract Doc Bytes| Storage
    API -->|Provider Abstraction| Gemini
    API -->|Provider Abstraction| OpenAI
    Worker -->|Embeddings| Gemini
    Worker -->|Embeddings| OpenAI
    Worker -->|Emails| SMTP
    Worker -->|Push Alerts| FCM
```

---

## 2. Monorepo Blueprint (Planned for Phase 1)

```text
ProjectPilot-AI/
├── apps/
│   ├── api/                 # NestJS modular monolith backend + Prisma schema & migrations
│   │   ├── prisma/          # schema.prisma, migrations/, seed.ts
│   │   └── src/
│   │       ├── auth/
│   │       ├── users/
│   │       ├── organizations/
│   │       ├── memberships/
│   │       ├── teams/
│   │       ├── projects/        # includes milestones, deliverables, documents
│   │       ├── tasks/           # includes labels, subtasks, board ordering
│   │       ├── epics/           # includes user stories
│   │       ├── sprints/         # includes snapshots & retrospectives
│   │       ├── dependencies/    # DAG cycle detection & timeline conflict calc
│   │       ├── time-tracking/   # time entries & actual effort rollups
│   │       ├── budgets/         # budgets, line items, cost rates, variance
│   │       ├── notifications/   # in-app alerts, mentions, email dispatch
│   │       ├── comments/        # task comments, discussions, meeting notes
│   │       ├── attachments/     # file storage abstraction (local / GCS)
│   │       ├── reports/         # real-data KPIs, charts, CSV/MD/PDF exports
│   │       ├── ai/              # providers, orchestrator, tools, RAG, evals
│   │       ├── audit-logs/      # immutable security audit log service
│   │       ├── common/          # guards, decorators, filters, interceptors, outbox
│   │       └── database/        # PrismaService, tenant RLS context helper
│   ├── web/                 # Angular standalone feature-based web app
│   │   └── src/app/
│   │       ├── core/        # auth, interceptors, guards, theme, api client
│   │       ├── shared/      # reusable UI components, dialogs, charts, pipes
│   │       └── features/    # overview, my-tasks, projects, roadmap, sprints, teams, reports, ai-assistant, settings
│   └── mobile/              # Flutter app (Phase 6)
├── packages/
│   └── shared-types/        # Shared TS enums/contracts/OpenAPI-generated types
├── docs/                    # Phase 0+ living documentation
├── infra/                   # Dockerfiles, compose configs, GCP deployment manifests
├── .github/workflows/       # CI/CD pipelines
└── .env.example
```

> **Note:** Minor grouping keeps the exact module layout from Section 7 cleanly bounded without unnecessary micro-modules (`discussions`/`meeting_notes` inside `comments/` or collaboration sub-features; `milestones`/`deliverables`/`project_documents` inside `milestones/` and `projects/`).

---

## 3. Backend Module Dependency Rules

To prevent spaghetti imports and circular dependencies:

```mermaid
flowchart TD
    Common["common/ & database/"]
    Identity["auth/ users/ organizations/ memberships/ audit-logs/"]
    CorePM["teams/ projects/ milestones/ tasks/ dependencies/ epics/ sprints/"]
    Collab["comments/ attachments/ notifications/ time-tracking/ budgets/"]
    Analytics["reports/"]
    AI["ai/ (calls domain services via typed tools)"]

    Identity --> Common
    CorePM --> Identity
    Collab --> CorePM
    Analytics --> CorePM
    Analytics --> Collab
    AI --> CorePM
    AI --> Collab
    AI --> Analytics
```

**Strict Boundaries:**
- Controllers contain **zero business logic** (parse DTO → delegate to Service → return mapped response).
- Services never import another module's Prisma queries directly when invariants exist; they call the owning module's exported Service (e.g., `ai/` calls `TasksService.createTask()` — never raw `prisma.task.create()` — so RBAC, sequential `task_key`, cycle checks, notifications, and activity logs always fire identically).
- `database/` exposes `PrismaService` and `TenantDbContext.runInTenant(orgId, fn)` for RLS-safe transactional execution.
- Circular imports are forbidden (verified by ESLint `import/no-cycle`).

---

## 4. HTTP Request Lifecycle Pipeline

```mermaid
flowchart LR
    Req["Incoming HTTP Request"] --> Sec["Helmet + CORS + RequestId"]
    Sec --> Rate["Rate Limiter (Throttler)"]
    Rate --> Auth["JwtAuthGuard"]
    Auth --> Tenant["TenantContextGuard (validates org membership & sets RLS)"]
    Tenant --> RBAC["PermissionsGuard (org + project role resolution)"]
    RBAC --> Pipe["Global ValidationPipe (DTO whitelist & transform)"]
    Pipe --> Ctrl["Controller -> Service (DB Transaction)"]
    Ctrl --> Audit["Activity / Audit / Outbox Write"]
    Audit --> Resp["Response Serialization Interceptor"]
    Ctrl -.->|Exception| Filter["Global HttpExceptionFilter (standard envelope + correlationId)"]
```

### Cross-Cutting Conventions
- **Consistent Error Envelope:** `{ statusCode, error, message, details?, correlationId, timestamp, path }` (never leaks stack traces or SQL internals in production).
- **Pagination:** Standard `?page=1&limit=25&sortBy=createdAt&sortOrder=desc` (max `limit=100`) returning `{ data: T[], meta: { page, limit, total, totalPages } }`. Cursor pagination optional for high-volume activity/chat feeds.
- **Optimistic Concurrency:** Tasks support an integer `version` field (`If-Match` / body `version`) to prevent silent overwrites when two team members edit the same task simultaneously.
- **Idempotency:** `Idempotency-Key` header enforced on AI plan approvals, mutating AI tool confirmations, and critical workflow POST actions.
- **Structured Logging:** Pino JSON logger with automatic redaction of `authorization`, `cookie`, `password`, `token`, `apiKey`.

---

## 5. Frontend Architecture (Angular)

- **Standalone Components & Lazy Routes:** Each top-level feature (`overview`, `my-tasks`, `projects`, `roadmap`, `sprints`, `teams`, `reports`, `ai-assistant`, `settings`) is lazy-loaded.
- **State Management:** Pragmatic mix of **Angular Signals** (local/derived UI state, active org, theme, active filters) and **RxJS** (HTTP streams, debounced search, cancellation, SSE/polling) — no heavyweight NgRx boilerplate unless state complexity demands it.
- **HTTP Interceptors:**
  1. `authInterceptor`: Attaches `Authorization: Bearer <accessToken>` and `X-Organization-Id: <activeOrgId>`.
  2. `refreshInterceptor`: On `401`, performs a single-flight mutexed `POST /auth/refresh` (cookie-based) and replays failed requests once; redirects to login if refresh fails.
  3. `errorInterceptor`: Maps API error envelopes to user-friendly banners/toasts + correlation IDs.
- **API Client Typing:** DTO/response interfaces shared via `packages/shared-types` or generated directly from NestJS Swagger `openapi.json` so frontend/backend contracts never drift.
- **Design System & Theming:** Semantic CSS custom properties (`--bg-surface`, `--text-primary`, `--border-subtle`, `--accent`, etc.) supporting seamless light/dark mode switching.

---

## 6. File Storage & Async Outbox Strategy

### File Storage Abstraction
`StorageProvider` interface with two implementations:
- `LocalDiskStorageProvider` (Docker volume outside web root, dev/test).
- `GcsStorageProvider` (Google Cloud Storage private bucket with signed URLs or streamed RBAC-checked proxy download, production).

### Background Work Without Premature Redis
Document text extraction, embedding generation, email sending, and notification fan-out write a row to `outbox_events` inside the originating PostgreSQL transaction. A lightweight in-process NestJS polling worker (`@nestjs/schedule` / `SKIP LOCKED`) processes jobs safely with exponential backoff retries. This keeps Docker Compose and Cloud Run deployments lean (no extra Redis cost/ops). When horizontal throughput exceeds DB polling capacity, the outbox interface swaps cleanly to Cloud Tasks / BullMQ ([ADR-011](../../ARCHITECTURE_DECISIONS.md#adr-011-db-backed-outbox-and-in-process-worker-before-redis)).

---

## 7. Deployment Topology (Local Dev vs GCP Production)

| Layer | Local Development (Docker Compose) | Production (GCP, Phase 6) |
|---|---|---|
| Web Frontend | Angular dev server (`:4200`) or Nginx container | Cloud Run (Nginx static SPA) or Firebase Hosting |
| Backend API | NestJS watch container (`:3000`) | Cloud Run (stateless container, auto-scale 0→N) |
| Database | `pgvector/pgvector:pg16` Docker container | Cloud SQL for PostgreSQL 16 (`pgvector` enabled, PITR) |
| File Storage | Local Docker volume (`./var/uploads`) | Private Cloud Storage bucket (IAM-bound) |
| Email | Mailpit container (`:1025` SMTP / `:8025` UI) | Transactional SMTP API (Resend/SendGrid/SES) |
| Secrets | Local `.env` (gitignored) | GCP Secret Manager mounted into Cloud Run |
| Observability | Pretty Pino logs | Cloud Logging + Cloud Monitoring + Uptime Checks |

---

## 8. Key Architectural Risks & Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Cross-tenant leak via forgotten `WHERE organization_id` | Critical | Composite FKs + PostgreSQL RLS + automated cross-tenant integration tests |
| Circular task dependencies breaking Gantt schedule | High | Transactional DAG DFS/BFS cycle check before insert; reject with cycle path |
| Burndown chart drift from retroactive task edits | Medium | Daily immutable `sprint_snapshots` + explicit `sprint_tasks` outcome history |
| LLM latency/outage stalling API event loop | High | Strict timeouts (45 s), bounded retries, graceful degradation banner, async RAG indexing |
| Large file uploads exhausting API RAM | Medium | Streaming upload handling, strict size cap (10–25 MB), MIME magic-byte verification |
| Schema drift between Prisma and RLS/pgvector SQL | Medium | All RLS policies, partial indexes & HNSW indexes live in versioned Prisma SQL migrations tested on fresh DB in CI |
