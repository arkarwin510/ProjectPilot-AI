# ProjectPilot AI — Implementation Checklist

> **Last Updated:** 2026-12-20  
> **Honest Rule:** Items are `[x]` only when implemented, compiled, and unit/build-verified. Items requiring live PostgreSQL (Docker Desktop / DB credentials), live LLM API keys (`GEMINI_API_KEY` / `OPENAI_API_KEY`), or Flutter remain `[~]` or `[ ]` clearly below.

---

## 1. Foundation, Database, Auth & Organization
- [x] Monorepo setup (`npm` workspaces: `packages/shared-types`, `apps/api`, `apps/web`), strict TS, ESLint (0 errors), Prettier, `docker-compose.yml`, Dockerfiles, GitHub Actions CI
- [x] Full Prisma schema (`apps/api/prisma/schema.prisma`) + `prisma generate` verified + 2 SQL migrations with `FORCE ROW LEVEL SECURITY` (`20261220000001_init_foundation`, `20261220000002_full_domain_schema`)
- [x] Idempotent seed script (`apps/api/prisma/seed.ts`) covering 2 isolated orgs, 7 role-diverse users, teams, projects, milestones, deliverables, budgets, epics, stories, sprints, snapshots, tasks, dependencies, comments, discussions, meeting notes, decisions, action items, time entries, notifications, and activity logs
- [x] Auth API (`register`, `login`, `refresh` w/ token-family reuse detection, `logout`, `logout-all`, `sessions`, `password-reset`) + unit tests passing
- [x] Organizations & Memberships API (`create`, `list`, `current`, `update`, `admin/organizations`, invites, resend, revoke, accept, last-admin guard) + unit tests passing
- [x] Angular auth pages, onboarding, shell, org switcher, theme toggle, Settings (Profile, Security/Sessions, Organization, Members/Invites, Audit Logs) + production build & Karma tests passing
- [x] Executed migrations + seed + `test:api:int` (`20261220000001_init_foundation`, `20261220000002_full_domain_schema`, demo seed, 5/5 live DB tests passed)

## 2. User Management & RBAC
- [x] Shared 6-role RBAC matrix (`packages/shared-types`), `JwtAuthGuard`, `TenantContextGuard` (404 anti-enumeration), `PermissionsGuard`, `ProjectAccessService`
- [x] `VIEWER_CLIENT` `isInternal` filtering & budget/cost-rate DTO stripping
- [x] Unit tests passing (`test/rbac.spec.ts`)
- [x] Live PostgreSQL RLS integration suite (`test/tenant-isolation-rbac.integration.spec.ts`) passed (5/5 in 4.1s)

## 3. Project Management
- [x] DB schema & migration: `projects`, `project_members`, `project_teams`, `milestones`, `deliverables`, `activity_logs`
- [x] Backend `projects/` module (CRUD, lifecycle transition machine, real health indicator calculation, members/teams, milestones, deliverables, activity feed)
- [x] Angular `ProjectsListComponent` & `ProjectWorkspaceComponent` (Overview, Milestones, Lifecycle, Members, Activity)

## 4. Task Management & Kanban
- [x] DB schema & migration: `tasks`, `task_assignees`, `labels`, `task_labels`, `task_dependencies`
- [x] Backend `tasks/` module (sequential `task_key`, subtasks depth 2, multi-assign, labels, Kanban move, optimistic `version` check, DAG cycle detection, My Tasks) + unit tests (`domain-rules.spec.ts`)
- [x] Angular Kanban board, Task Detail Drawer, My Tasks screen

## 5. Team Collaboration
- [x] DB schema & migration: `teams`, `team_members`, `task_comments`, `discussions`, `discussion_posts`, `meeting_notes`, `decisions`, `action_items`, `notifications`
- [x] Backend `teams/`, `notifications/`, comments (`@email` mentions), discussions, meeting notes/decisions/action items + promote-to-task
- [x] Angular Teams & Collaboration tab screens + live top-bar Notification Bell drawer (unread badge, mark read / mark all read)

## 6. Agile & Sprint Management
- [x] DB schema & migration: `epics`, `user_stories`, `sprints`, `sprint_tasks`, `sprint_snapshots`
- [x] Backend `agile/` module (epics, stories, sprints, single-active partial unique index, atomic completion carryover, daily snapshots, velocity)
- [x] Angular Backlog & Sprints tab, Velocity chart, Org Sprints Overview screen

## 7. Roadmaps, Gantt Timeline & Resource Workload
- [x] Backend timeline API (epics, milestones, dependency conflict detection) & workload API (remaining est. hours vs weekly capacity)
- [x] Angular Portfolio Roadmap, Project Gantt Timeline & Teams Workload table

## 8. Budgets, Time Tracking & Reporting
- [x] DB schema & migration: `project_budgets`, `budget_line_items`, `time_entries` (`hourly_rate_snapshot`)
- [x] Backend `budgets/` & `reports/` (overview KPIs, project summary, budget utilization alerts, CSV & Markdown export)
- [x] Angular live Overview Dashboard, Budget tab, Time Entry logger, Reports & Export screen

## 9. AI Integration, Project Assistant, Planner & Tool Execution
- [x] DB schema & migration: `ai_plan_drafts`, `ai_conversations`, `ai_messages`, `ai_tool_executions`
- [x] Provider-independent `LLMProvider` (`GeminiProvider`, `OpenAIProvider`, `ProviderRegistryService` w/ honest 503 status when unconfigured)
- [x] All 10 predefined backend tools (`get_project_summary`, `get_overdue_tasks`, `get_team_workload`, `get_sprint_progress`, `generate_project_report`, `search_project_documents`, `create_task`, `update_task`, `assign_task`, `create_milestone`)
- [x] Human-in-the-loop confirmation, `Idempotency-Key`, atomic approval claim, RBAC re-check, prompt-injection delimiters, hallucination filter
- [x] Project Plan Generation (`draft → edit → idempotent transactional approve`), Risk Analysis, Task Generation
- [x] Angular AI Assistant, AI Project Planner, Approval Cards, AI Logs, Project AI Insights tab
- [x] Deterministic AI evaluation suite passing (`test/ai-evaluation.spec.ts`)
- [ ] Live Gemini / OpenAI API verification (requires `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env`)

## 10. RAG & Document Management
- [x] DB schema & migration: `project_documents`, `document_embeddings` (conditional `pgvector` HNSW + GIN FTS), `attachments`
- [x] Backend `attachments/` (MIME/size validation, SHA-256, safe disk storage, authorized downloads) & `RagService` (chunking, embedding hook, hybrid cosine + keyword retrieval, tenant/project/viewer scoping)
- [x] Angular Project Documents upload/index/delete UI
- [ ] Binary PDF/DOCX text parser package (`.md`, `.txt`, `.csv`, `.json` work natively today)

## 11. Deployment Readiness & CI/CD
- [x] `docker-compose.yml` (`pgvector/pgvector:pg16`, `mailpit`, `api`, `web` profiles), `api.Dockerfile`, `web.Dockerfile`, `nginx.conf`, `.env.example`
- [x] GitHub Actions CI (`.github/workflows/ci.yml`)
- [x] GCP Cloud Run deployment pipeline (`infra/gcp/cloudbuild.yaml`, `infra/gcp/README.md`)
- [ ] Docker Desktop container boot & smoke verification (daemon currently stopped on host)

## 12. Flutter Mobile Application (Post-Web Stability)
- [ ] Not started (deferred until live DB integration tests & web verification complete)
