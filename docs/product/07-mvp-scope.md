# MVP Scope & Out-of-Scope Definition

> **Version:** 1.0 (Phase 0 Proposal)  
> **Guiding Rule:** Every feature shipped in a phase must be backed by real persistence, validation, authorization, and tests. Anything deferred is explicitly labeled **Planned / Unavailable**.

---

## 1. Release Horizon Summary

| Tier | Phases | Goal |
|---|---|---|
| **Core SaaS MVP (Shippable Portfolio Milestone)** | Phases 1–4 | Secure multi-tenant web SaaS with Auth, RBAC, Projects, Tasks/Kanban, Agile/Sprints, Timeline/Workload, Real-data Reports, and Core AI Project Manager (Plan Gen, Task Gen, Risk Analysis, Assistant, Controlled Actions) |
| **Advanced SaaS v1.1** | Phase 5 | RAG Document Indexing & Citations, Project Discussions & Meeting Notes/Decisions, Full Budget/Cost Rate/Time Entries, Task Attachments, PDF Exports, Notification Preferences |
| **Mobile & Cloud Production v1.2** | Phase 6 | Flutter mobile app (Android/iOS), FCM push notifications, GCP Cloud Run/Cloud SQL/Cloud Storage deployment, full CI/CD hardening & production readiness audit |

---

## 2. In-Scope Breakdown by Phase

### In-Scope: MVP Core (Phases 1–4)
- **Foundation (P1):** Monorepo setup, Docker Compose (`postgres:pgvector` + Mailpit), Prisma schema & migrations, Auth (register/login/logout/refresh rotation/sessions/password reset), Organizations, Invitations, 6-role RBAC + project membership overrides, Audit Logs, Angular shell (light/dark theme, responsive nav, auth guards), health endpoints, CI pipeline skeleton.
- **Core PM (P2):** Projects & lifecycle transitions, Teams & assignments, Milestones & Deliverables, Tasks (subtasks, multi-assign, labels, dependencies with cycle detection, comments with `@mentions`, activity history), Kanban board (DnD) + list view + My Tasks, basic in-app notifications, live Organization Overview dashboard, idempotent demo seed script.
- **Agile & Reporting (P3):** Epics, User Stories, Product Backlog, Sprints (start/complete/carryover), Story points, Velocity & Burndown charts, Roadmap, Gantt-style Timeline with dependency conflict detection, Resource Workload view, Real-data Reports + CSV/Markdown export.
- **AI Project Manager (P4):** Provider abstraction (Gemini + OpenAI), Project Plan Generation (`AIPlanDraft` → edit → approve transactional commit), Task Generation, Data-grounded Risk Analysis, AI Project Assistant (authorized read tools), Controlled Workflow Automation (human confirmation + idempotency), AI execution/token/cost logs, AI evaluation test suite.

### In-Scope: Advanced v1.1 (Phase 5)
- Project Documents upload/versioning + text extraction + chunking + `pgvector` RAG + inline citations.
- Project Discussions, Meeting Notes, Decisions, and one-click Action Items → Tasks.
- Full Budget & Resource Costing (budget category lines, restricted hourly cost rates, `TimeEntry` logging, estimated vs actual cost & utilization alerts).
- File attachments on tasks/comments, printable/PDF report exports, granular notification preferences & scheduled deadline digest job.

### In-Scope: Mobile & Deployment v1.2 (Phase 6)
- Flutter app sharing `/api/v1` (Auth, Org switch, Overview, My Tasks, Task detail/comments/status, Notifications, AI Assistant Q&A + action approvals).
- FCM push notifications.
- GCP deployment (Cloud Run, Cloud SQL Postgres + `pgvector`, Cloud Storage, Secret Manager), GitHub Actions deploy pipeline, observability dashboards, load/security smoke checks, portfolio README with screenshots & demo guide.

---

## 3. Explicitly Out-of-Scope (Not Planned for v1)

To keep scope focused, maintainable, and portfolio-grade rather than sprawling:

| Excluded Feature | Rationale |
|---|---|
| Billing / Stripe Subscription Checkout & Seat Metering | Adds PCI/webhook/tax complexity unrelated to demonstrating core PM + AI SaaS architecture; documented as future SaaS extension. |
| SSO / SAML / SCIM Enterprise Directory Sync | Requires external IdP tenants; standard JWT + refresh sessions + RBAC covers enterprise-ready fundamentals cleanly. |
| Real-Time CRDT Collaborative Rich-Text Editing | High complexity (Yjs/WebSockets); standard Markdown editing with optimistic conflict detection (`version` / `updatedAt`) satisfies v1 cleanly. |
| Bidirectional Jira / GitHub / Slack Sync Integrations | Deferred past v1 to avoid third-party OAuth maintenance; clean webhook/outbox hooks leave room for later integration. |
| Custom Workflow Builder / Arbitrary Scripting Engine | Fixed well-tested lifecycle state machines prevent broken KPI/burndown math. |
| Automated AI Execution Without Human Confirmation | Explicitly prohibited for sensitive/mutating actions by product safety requirements. |
| Microservices / Kubernetes Cluster | Over-engineered for current scale; modular monolith deployed on Cloud Run is cleaner and lower cost. |

---

## 4. Definition of "Done" Per Feature

A feature may only be marked **Completed** in `PROJECT_STATUS.md` when:
1. Database migration (if schema changed) applies cleanly from scratch and seed script remains idempotent.
2. Backend controller, service, DTO validation, RBAC/tenant guard, Swagger metadata, and error handling are implemented.
3. Frontend UI handles loading, empty, error, validation, light/dark themes, and responsive layout — zero mock data.
4. Relevant unit/integration/auth/multi-tenant tests (and AI evals for AI features) pass locally/in CI.
5. `PROJECT_STATUS.md` and `CHANGELOG.md` are updated.
