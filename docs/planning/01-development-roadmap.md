# Development Roadmap — ProjectPilot AI

> **Delivery Model:** Controlled Phased Execution (Phase 0 → Phase 6)  
> **Gate Rule:** Each phase concludes with verified tests, honest status reporting, updated `PROJECT_STATUS.md` / `CHANGELOG.md`, and review before proceeding.

---

## 1. Visual Roadmap

```mermaid
flowchart LR
    P0["Phase 0: Discovery & Docs (Current)"] --> P1["Phase 1: Foundation (Auth, Org, RBAC, Shell)"]
    P1 --> P2["Phase 2: Core PM (Projects, Tasks, Kanban, Dashboard)"]
    P2 --> P3["Phase 3: Agile & Reporting (Sprints, Timeline, Analytics)"]
    P3 --> P4["Phase 4: AI Project Manager (Plans, Risk, Assistant, Tools)"]
    P4 --> P5["Phase 5: Advanced SaaS (RAG, Budgets, Collab, Exports)"]
    P5 --> P6["Phase 6: Mobile & Cloud Prod (Flutter, GCP, CI/CD)"]
```

---

## 2. Phase Breakdown & Exit Gates

| Phase | Business Objective | Key Deliverables | Indicative Effort* | Exit / Acceptance Gate |
|---|---|---|---:|---|
| **Phase 0** *(Current)* | Align product, architecture, data, AI safety, API, UX, and testing before coding | 15 planning deliverables in `docs/`, `PROJECT_STATUS.md`, `CHANGELOG.md`, `ARCHITECTURE_DECISIONS.md` | 1–2 days | User reviews docs and answers Phase 1 discovery questions |
| **Phase 1: Foundation** | Stand up secure, multi-tenant full-stack foundation | Monorepo (`apps/api`, `apps/web`, `packages/shared-types`), Docker Compose (`pgvector` + Mailpit), Prisma base schema + RLS migrations, Auth + rotating refresh sessions + password reset, Orgs & Invites, 6-role RBAC + project membership guards, Audit logs, Health checks, Angular layout shell (light/dark, responsive), GitHub Actions CI | 1.5–2 weeks | E2E-1 & E2E-2 pass; cross-tenant RLS test suite passes; Swagger served; `docker compose up` works cleanly |
| **Phase 2: Core PM** | Deliver usable day-to-day project & task management | Projects (lifecycle + health), Teams, Milestones & Deliverables, Tasks (subtasks, multi-assign, labels, dependencies w/ cycle check, comments w/ `@mentions`, activity), Kanban board (DnD) + List + My Tasks, Basic notifications, Live Org Overview dashboard, Idempotent demo seed | 2–2.5 weeks | E2E-3 & E2E-4 pass; zero hardcoded dashboard stats; seed populates realistic multi-role demo org |
| **Phase 3: Agile & Reporting** | Enable Agile delivery, scheduling, and analytics | Epics, User Stories, Product Backlog, Sprints (start/complete/carryover + snapshots + retro), Velocity & Burndown charts, Portfolio Roadmap, Gantt-style Timeline + schedule conflict preview/apply, Resource Workload view, Reports + CSV/MD export | 2–2.5 weeks | E2E-5 & E2E-8 pass; burndown & velocity verified mathematically by integration tests |
| **Phase 4: AI Project Manager** | Embed grounded, safe AI planning and automation | `LLMProvider` (Gemini + OpenAI), Project Plan Generation (`AIPlanDraft` → edit → transactional approve), Task Generation, Evidence-grounded Risk Analysis, AI Assistant + read tools, Controlled write tools w/ human approval + idempotency, AI audit/cost logs, AI evaluation suite | 2–3 weeks | E2E-6, E2E-7 & E2E-9 pass; AI eval suite passes (schemas, grounding, injection, 429/timeout, duplicate action) |
| **Phase 5: Advanced SaaS** | Complete enterprise collaboration, RAG, and costing | Project Documents + extraction + chunking + `pgvector` hybrid RAG + citations, Discussions, Meeting Notes/Decisions/Action Items, Task Attachments, Budgets/Line Items/Cost Rates/Time Entries + utilization alerts, PDF exports, Notification prefs & deadline digest outbox job | 2–3 weeks | RAG isolation & citation tests pass; estimated vs actual budget math verified; zero orphan vectors on delete |
| **Phase 6: Mobile & Prod** | Ship companion mobile app & production GCP deployment | Flutter app (`apps/mobile`) integrated with `/api/v1`, FCM push notifications, GCP Cloud Run + Cloud SQL (`pgvector`) + GCS + Secret Manager Terraform/scripts, deploy CI/CD, security/load smoke check, portfolio README + screenshots + demo guide | 2.5–3.5 weeks | Prod health checks green; mobile core flows verified; public portfolio docs complete |

*\*Indicative effort assumes one senior full-stack engineer working focused sprints; adjust based on weekly cadence.*

---

## 3. Pre-Phase-1 Readiness Checklist

Before scaffolding code in Phase 1:
- [ ] Review and approve PRD, RBAC Matrix, ERD, and AI Architecture.
- [ ] Confirm open discovery items in [Existing Codebase Assessment](../product/01-existing-codebase-assessment.md#5-discovery-questions-requiring-user-confirmation) (external AI agent repo, `pnpm` vs `npm`, Angular Material vs Tailwind+CDK, JWT vs Firebase Auth, default AI provider, license).
- [ ] Verify host Node.js LTS (target Node 22 LTS) and Docker Desktop running smoothly (`Docker 29.2.1` already observed).
- [ ] Decide initial GitHub branch protection / commit convention (`Conventional Commits`).

---

## 4. Phase 1 Detailed Implementation Preview

Each phase follows the workflow required by Section 14 (Business Objective → User Stories → Acceptance Criteria → Technical Approach → Modules/DB Changes → Tasks → Risks). Once Phase 0 is approved, Phase 1 will begin with:
1. Monorepo scaffold + ESLint/Prettier/TypeScript strict configs + `.env.example` + `LICENSE` + `CONTRIBUTING.md` + initial `README.md`.
2. `docker-compose.yml` (`pgvector/pgvector:pg16`, `axllent/mailpit`) + Dockerfiles.
3. Prisma foundation migration (Users, Sessions, ResetTokens, Orgs, Members, Invites, Teams, Projects stub or core membership links, AuditLogs, OutboxEvents) + PostgreSQL RLS migration + non-superuser app role.
4. NestJS `common/`, `database/`, `auth/`, `users/`, `organizations/`, `memberships/`, `audit-logs/` modules + Swagger.
5. Angular app shell, auth pages, onboarding, org switcher, settings (profile/sessions/members/invites/audit), theme toggle.
6. GitHub Actions CI (`lint`, `typecheck`, `test`, `build`) + Playwright setup for E2E-1, E2E-2, and auth/tenant checks.
