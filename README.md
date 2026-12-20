# ProjectPilot AI

**ProjectPilot AI** is an AI-powered, multi-tenant project management and team collaboration SaaS platform built with **Angular 20**, **NestJS 11**, **TypeScript**, **PostgreSQL** (`pgvector` + Row-Level Security), **Prisma ORM 6**, **Docker**, and **GitHub Actions**.

> **Current Stage:** Core Web Platform, Backend API, Database Schema, Seed Data, and Deterministic AI Engine Implemented & Verified  
> See [PROJECT_STATUS.md](./PROJECT_STATUS.md) and [IMPLEMENTATION_CHECKLIST.md](./IMPLEMENTATION_CHECKLIST.md) for the exact status of every module, test suite, and remaining item.

---

## 1. Product Overview & Business Problems Solved

Modern delivery teams juggle disconnected tools for planning, Agile execution, scheduling, budgets, and risk analysis. ProjectPilot AI unifies those workflows in one multi-tenant workspace:

- **Strict Multi-Tenant Isolation:** Organization-scoped backend guards (`404` anti-enumeration), composite `(project_id, organization_id)` foreign keys, and PostgreSQL `FORCE ROW LEVEL SECURITY`.
- **Six-Role RBAC:** `Super Admin`, `Organization Admin`, `Project Manager`, `Team Lead`, `Developer`, and `Viewer / Client` enforced server-side across API endpoints, project access overrides, and AI tools (`isInternal` filtering for client/viewer safety).
- **Real Database-Computed Analytics:** Overview KPIs, project health (`ON_TRACK` / `AT_RISK` / `CRITICAL`), sprint velocity, resource workload, budget utilization, and CSV/Markdown exports are calculated directly from PostgreSQL — no hardcoded chart data.
- **Grounded, Safe AI Project Manager:** Provider-independent Gemini & OpenAI REST adapters with structured JSON validation, acyclic dependency checks, deterministic risk-reference filtering, predefined authorized tools, human-in-the-loop approval gates, `Idempotency-Key` protection, and full audit logging.

---

## 2. Key Implemented Features

### Authentication, Organizations & RBAC
- Registration, login, logout, logout-all, active session listing & revocation, rotating `HttpOnly` refresh cookies with token-family reuse detection, password reset flow (SMTP / Mailpit), and password change.
- Multi-tenant organization creation, workspace switching, organization settings (currency, timezone, weekly hours, default AI provider & monthly token cap), single-use hashed email invitations (create, resend, revoke, email-verified accept), last-`ORG_ADMIN` protection, append-only tenant audit logs, and audited Super Admin platform routes (`/api/v1/admin/*`).

### Project, Task, Agile & Planning Workflows
- **Projects:** Keyed projects (`PPA`, `MOB`), objectives, scope, lifecycle state machine (`PLANNING → ACTIVE → ON_HOLD → COMPLETED → ARCHIVED`), computed health indicators with explanations, project member role overrides, team assignment, milestones, deliverables, and activity feed.
- **Tasks & Kanban:** Sequential project keys (`PPA-11`), subtasks (depth 2), multi-assignees, labels, Kanban board & list views, Task Detail Drawer, optimistic locking (`version`), **transactional DAG cycle detection** for blocking dependencies, and cross-project **My Tasks** (with overdue filter).
- **Agile & Sprints:** Epics with rollup progress, user stories/backlog, sprint planning, single-active sprint enforcement, atomic sprint completion with carryover disposition, daily `sprint_snapshots`, velocity trend, and retrospective notes.
- **Roadmap, Gantt Timeline & Workload:** Portfolio roadmap across authorized projects, Gantt-style project timeline with finish-to-start dependency conflict detection, team management, and member capacity vs. allocated workload overview.

### Collaboration, Budgets, Documents & Reports
- **Collaboration:** Task comments with `@email` mention notifications, top-bar notification bell drawer (unread count, mark read / mark all read), pinned project discussions & replies, meeting notes, decisions, and one-click action-item promotion to tasks.
- **Budgets & Time Tracking:** Task time entries that roll up `actual_hours` and freeze `hourly_rate_snapshot`, plus project budgets & line items separating estimated vs. actual labor/non-labor cost with threshold alerts (`budget:read` restricted).
- **Reports & Exports:** Live organization overview dashboard, project summary report (strips internal/budget fields for viewers), and downloadable CSV / Markdown exports.
- **Documents & Attachments:** Validated file upload/download (MIME allow-list, 25 MB limit, SHA-256 checksum, safe disk storage) and project document indexing for RAG.

### AI Project Manager & RAG
- **Provider Abstraction:** `GeminiProvider` and `OpenAIProvider` implemented directly over official REST APIs (no vendor SDK bloat) with timeouts, retries, token/cost telemetry, and honest `GET /api/v1/ai/status` reporting (returns HTTP `503` when credentials are absent — never mock answers).
- **Capabilities:** AI Project Plan Generation (`AIPlanDraft` → edit → idempotent transactional commit), Task Generation & Requirement Analysis, Evidence-Grounded Risk Analysis (anti-hallucination filter), Multi-Turn AI Assistant with RAG citations, and Execution/Usage Audit Logs.
- **Predefined Backend Tools (10):**
  - Read tools: `get_project_summary`, `get_overdue_tasks`, `get_team_workload`, `get_sprint_progress`, `generate_project_report`, `search_project_documents`.
  - Write tools *(human approval + `Idempotency-Key` + RBAC re-check always required)*: `create_task`, `update_task`, `assign_task`, `create_milestone`.
- **RAG Pipeline:** Text chunking with heading preservation, optional vector embeddings, and hybrid cosine + keyword retrieval scoped strictly to `(organization_id, project_id, is_internal)`.

---

## 3. Architecture & Technology Stack

```text
ProjectPilot-AI/
├── apps/
│   ├── api/                 # NestJS 11 modular monolith + Prisma ORM 6 + migrations & seed
│   │   ├── prisma/          # schema.prisma, migrations/ (SQL + RLS), seed.ts
│   │   ├── scripts/         # run-with-env.js (loads root .env for Prisma CLI & Jest int tests)
│   │   ├── src/             # auth, users, organizations, memberships, audit-logs, notifications,
│   │   │                    # teams, projects, tasks, agile, budgets, reports, attachments, ai, common, database
│   │   └── test/            # Unit, AI evaluation & live PostgreSQL RLS integration tests
│   └── web/                 # Angular 20 standalone SPA (Signals + RxJS, semantic light/dark CSS tokens)
├── packages/
│   └── shared-types/        # Shared TS enums, RBAC permission matrix & DTO interfaces
├── infra/
│   ├── docker/              # api.Dockerfile, web.Dockerfile, nginx.conf, postgres-init.sh
│   └── gcp/                 # cloudbuild.yaml & Cloud Run deployment guide
├── docs/                    # Phase 0 PRD, ERD, system, AI, API, UX, roadmap & testing docs
└── .github/workflows/ci.yml # GitHub Actions CI (lint, format, migrations, build, unit, RLS int, Karma)
```

- **Monorepo:** `npm` workspaces (`packages/shared-types`, `apps/api`, `apps/web`)
- **Database:** PostgreSQL 16+ (conditional `pgvector` HNSW + GIN FTS + `FORCE ROW LEVEL SECURITY`)
- **Dev Email:** Mailpit SMTP catcher (`:1025` SMTP / `:8025` Web UI)
- **Production Target:** GCP Cloud Run + Cloud SQL for PostgreSQL + Cloud Storage + Secret Manager

---

## 4. Local Development Setup

### Prerequisites
- Node.js `>= 22 LTS` & npm `>= 10`
- PostgreSQL 16+ *(either via Docker Desktop `pgvector/pgvector:pg16` or a local PostgreSQL server)*

### Quick Start
```powershell
# 1. Install workspace dependencies
npm install

# 2. Configure environment variables (at repo root)
Copy-Item .env.example .env
# Edit .env with strong random JWT_ACCESS_SECRET and your DB connection strings.
# Use a non-superuser app role (projectpilot_app) for DATABASE_URL to enforce RLS.

# 3. Optional: Start PostgreSQL 16 (pgvector) + Mailpit via Docker Compose
npm run docker:up

# 4. Generate Prisma client, apply migrations, and seed demo data
# (apps/api/scripts/run-with-env.js automatically loads the root .env)
npm run db:generate
npm run db:migrate:deploy
npm run db:seed

# 5. Build shared types (once, or after changes in packages/shared-types)
npm run build:shared

# 6. Start backend API (http://localhost:3000/api/v1 · Swagger: http://localhost:3000/api/docs)
npm run dev:api

# 7. In a second terminal, start Angular web app (http://127.0.0.1:4200 / http://localhost:4200)
npm run dev:web
```

> **Windows IPv4 Note:** `dev:web` binds `--host 127.0.0.1` and proxies `/api` to `http://127.0.0.1:3000` so local tooling and browsers work reliably even when IPv6 `::1` loopback is restricted.

### Seeded Local Demo Accounts (`npm run db:seed`)

All demo accounts use password **`PilotDemo!2026`** *(local dev seed only — override via `SEED_DEMO_PASSWORD`)*.

| Email | Role | Organization | Access Scope |
|---|---|---|---|
| `maya@acme.local` | **Organization Admin** | Acme Studio (`PPA`, `MOB`) | Full org settings, members, invites, audit logs, budgets, projects & AI |
| `priya@acme.local` | **Project Manager** | Acme Studio (`PPA`, `MOB`) | Projects, sprints, milestones, budgets, reports & AI plan approvals |
| `devon@acme.local` | **Team Lead** | Acme Studio (`PPA`) | Backlog, assignments, sprint tasks, discussions & risk analysis |
| `sam@acme.local` | **Developer** | Acme Studio (`PPA`) | My Tasks, task updates, comments & time entries (`403` on admin/budget) |
| `elena@client.local` | **Viewer / Client** | Acme Studio (`PPA`) | Read-only non-internal view (`403` on edits, internal notes, budgets, AI) |
| `jordan@betalabs.local` | **Organization Admin** | Beta Labs (`BETA`) | Separate tenant — verifies Acme Studio data is isolated |
| `superadmin@projectpilot.local` | **Super Admin** | *(Platform only)* | Audited `/api/v1/admin/*` endpoints (no org membership by default) |

### Enabling Live AI Providers (Optional)
Add one or both keys in `.env` and restart `dev:api`:
```env
DEFAULT_AI_PROVIDER=gemini
GEMINI_API_KEY=...
OPENAI_API_KEY=...
```
Check live readiness at `GET http://localhost:3000/api/v1/ai/status`.

---

## 5. Verification & Test Status

```bash
npm run lint           # ESLint across shared-types, api & web
npm run format:check   # Prettier check
npm run build          # Builds shared-types, api & web (production)
npm run test:api       # Jest backend unit + AI evaluation tests
npm run test:api:int   # Jest live PostgreSQL HTTP + RLS isolation tests
npm run test:web       # Angular Karma unit tests (ChromeHeadless)
```

| Check | Last Executed Result |
|---|---|
| `npm run build` (`shared-types`, `api`, `web`) | **PASS** (Angular initial transfer: ~96 kB gzipped) |
| `npx tsc --noEmit -p apps/api/tsconfig.json` | **PASS** |
| `npm run db:migrate:deploy` & `npm run db:seed` | **PASS** (both migrations + idempotent seed verified on local PostgreSQL) |
| `npm run test:api` | **PASS** (5/5 suites, **29/29** unit + AI eval tests) |
| `npm run test:api:int` | **PASS** (1/1 suite, **5/5** live DB, RBAC & RLS tests) |
| `npm run test:web` | **PASS** (**5/5** Karma ChromeHeadless tests) |
| Live smoke test (`dev:api` + `dev:web` + proxy) | **PASS** (`health/ready`, Swagger `200`, SPA `200`, demo login & overview KPIs) |
| `npm run lint` | **PASS** (0 errors; `@typescript-eslint/no-explicit-any` warnings tracked for DTO typing polish) |

---

## 6. Known Limitations & Planned Work

- **Live AI Provider Calls:** Gemini and OpenAI REST adapters are implemented and unit-tested with failure/retry mocks, but live API calls have **not** been tested yet because no API keys are configured in this environment.
- **Binary PDF / DOCX RAG Extraction:** `.md`, `.txt`, `.csv`, and `.json` documents extract and index natively. Binary PDF/DOCX parsing requires installing a dedicated parser package and currently returns a clear validation message.
- **Kanban Drag-and-Drop & E2E Browser Suite:** Tasks currently move across statuses via board/detail controls and APIs; CDK drag-and-drop and Playwright E2E scripts are planned next.
- **Strict Frontend/API DTO Typing:** Remaining `no-explicit-any` lint warnings are tracked for replacement with generated OpenAPI/shared DTO interfaces.
- **Docker Full-Stack Smoke Test:** `docker-compose.yml` and Dockerfiles are in place; local container boot has not yet been verified on this host (Docker Desktop service was stopped).
- **Flutter Mobile App (`apps/mobile`):** Not started yet; planned after further web/E2E hardening.

---

## 7. Documentation

- [Documentation Index](./docs/README.md)
- [Implementation Checklist](./IMPLEMENTATION_CHECKLIST.md)
- [Project Status](./PROJECT_STATUS.md)
- [Changelog](./CHANGELOG.md)
- [Architecture Decision Records](./ARCHITECTURE_DECISIONS.md)
- [PRD](./docs/product/02-prd.md) · [RBAC Matrix](./docs/product/05-roles-and-permissions-matrix.md) · [Database ERD](./docs/database/01-erd-and-schema-design.md) · [AI Architecture](./docs/ai/01-ai-architecture.md) · [API Design](./docs/api/01-api-module-design.md)
- [GCP Cloud Run Deployment Guide](./infra/gcp/README.md)
- [Contributing Guide](./CONTRIBUTING.md)

---

## 8. License

[MIT License](./LICENSE)
