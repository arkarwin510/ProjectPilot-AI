# Changelog

All notable changes to **ProjectPilot AI** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-20

### Added
- **Monorepo & Infrastructure:** Configured `npm` workspaces (`packages/shared-types`, `apps/api`, `apps/web`), strict TypeScript base config, ESLint 9 flat config, Prettier, `.env.example`, `LICENSE` (MIT), `CONTRIBUTING.md`, `README.md`, `docker-compose.yml` (`pgvector/pgvector:pg16`, `mailpit`, `api`, `web`), Dockerfiles, Nginx SPA/proxy config, GitHub Actions CI (`.github/workflows/ci.yml`), and GCP Cloud Run build pipeline (`infra/gcp/cloudbuild.yaml`).
- **Database Schema & Migrations:** Complete normalized Prisma schema + SQL migrations (`20261220000001_init_foundation`, `20261220000002_full_domain_schema`) with composite tenant FKs, GIN full-text indexes, partial unique active-sprint index, conditional `pgvector` HNSW index, `FORCE ROW LEVEL SECURITY` policies, least-privilege `projectpilot_app` grants, and idempotent demo seed (`prisma/seed.ts`).
- **Backend Modules (`apps/api/src/`):**
  - `auth/`, `users/`, `organizations/`, `memberships/`, `audit-logs/`, `notifications/`, `teams/`, `projects/` (incl. `ProjectAccessService`, milestones, deliverables, lifecycle state machine, health computation), `tasks/` (incl. DAG cycle detection, optimistic locking, comments w/ `@email` mentions, discussions, meeting notes, decisions, action-item promotion), `agile/` (epics, stories, sprints, carryover completion, velocity, timeline conflicts, workload), `budgets/` (estimated vs actual, `hourly_rate_snapshot`, time entries), `reports/` (overview KPIs, summary, CSV & Markdown exports), `attachments/` (safe disk upload/download, project documents), `ai/` (Gemini & OpenAI REST adapters, provider registry, RAG chunking & hybrid retrieval, 10 typed tools w/ approval gate & idempotency, plan draft/approve transaction, risk analysis w/ anti-hallucination filter, task generation).
- **Frontend (`apps/web/src/`):** Angular 20 standalone responsive SaaS web app with semantic light/dark design tokens, auth flows, onboarding, org switcher, live Overview dashboard, Projects list & full tabbed Project Workspace (Overview, Kanban Board, Task Detail Drawer, Backlog/Sprints/Velocity, Timeline, Discussions/Meeting Notes, Documents/RAG, Budget, AI Insights, Members), My Tasks, Portfolio Roadmap, Sprints Overview, Teams & Workload, Reports & Exports, AI Assistant/Planner/Approvals/Logs, and full Settings (Profile, Security/Sessions, Organization, Members/Invites, Audit Logs).
- **Tests:** 29 passing backend unit + AI evaluation tests (`jest`) and 5 passing Angular Karma headless Chrome tests.

## [0.0.0] - 2026-12-20

### Added (Phase 0 — Discovery & Planning)
- Inspected empty repository (`arkarwin510/ProjectPilot-AI`) and authored full Phase 0 product, database, architecture, AI, API, UX, and planning docs under `docs/`.
