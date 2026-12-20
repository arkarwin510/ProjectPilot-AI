# Product Requirements Document (PRD) — ProjectPilot AI

> **Document Version:** 1.0 (Phase 0 Proposal)  
> **Last Updated:** 2026-12-20  
> **Status:** Pending Review

---

## 1. Executive Summary

**ProjectPilot AI** is a multi-tenant, AI-powered project management and team collaboration SaaS platform designed for software engineering teams, product organizations, and digital agencies. It unifies project planning, Agile execution (epics, stories, sprints), timeline/dependency scheduling, budget and resource tracking, and grounded AI decision support inside a single coherent workspace.

Unlike generic task trackers that bolt on a chat widget, ProjectPilot AI treats AI as an **auditable, permission-aware project management copilot**: it generates editable project plans and structured tasks, performs evidence-backed risk analysis from live database records, executes approved workflow actions through validated backend tools, and answers questions grounded in both relational project data and uploaded project documentation (RAG).

---

## 2. Problem Statement

Modern delivery teams struggle with four recurring operational gaps:

1. **Fragmented Planning-to-Execution Loops:** Scope docs, roadmaps, sprint boards, budgets, and risk logs live in separate tools, causing stale plans and invisible drift between estimates and actuals.
2. **Manual Decomposition Overhead:** Project managers spend hours translating ambiguous objectives into phases, epics, user stories, tasks, dependencies, and milestones.
3. **Reactive Risk Detection:** Schedule slips, blocked dependencies, overloaded engineers, and budget overruns are typically discovered during status meetings *after* deadlines are already missed.
4. **Unsafe / Ungrounded AI Tools:** Generic AI assistants hallucinate project status, bypass team permissions, lack audit trails, or mutate records without human oversight.

---

## 3. Product Vision & Differentiation

| Capability | Typical Jira / Asana / Linear Setup | ProjectPilot AI |
|---|---|---|
| Planning & Execution | Strong boards & sprints; budget/risk often require plugins | Unified Projects, Tasks, Epics/Stories, Sprints, Milestones, Timeline, Workload & Budgets |
| Project Kickoff | Manual setup or static templates | AI-generated structured plan (scope → epics → stories → tasks → dependencies → milestones → risks) with human review/edit/approve |
| Risk Analysis | Manual RAG status updates | Evidence-backed risk engine computed from live overdue, blocked, dependency, sprint, workload & milestone data |
| AI Action Safety | Unconstrained chat text or opaque automation | Predefined typed backend tools, RBAC enforcement, human confirmation gate for sensitive writes, idempotency, full execution audit log |
| Knowledge Grounding | Separate wiki search | Project-scoped RAG with `pgvector` embeddings and document citations |
| Multi-Tenancy | Enterprise tier only | Core architecture with strict org/project isolation & PostgreSQL RLS |

---

## 4. Target Users & Personas

| Persona | Role Mapping | Primary Goals | Key Pain Points |
|---|---|---|---|
| **Alex — Platform Operator** | `Super Admin` | Ensure tenant health, auditability, system reliability, and AI usage governance | Needs visibility into platform-level audit logs and org lifecycle without leaking tenant secrets |
| **Maya — Engineering Director / Founder** | `Organization Admin` | Onboard teams, configure roles/settings, track portfolio health and budget utilization | Struggles to compare delivery risk and cost across multiple concurrent projects |
| **Priya — Delivery / Project Manager** | `Project Manager` | Plan scope, milestones, sprints, budgets, dependencies; produce executive reports | Spends too much time breaking down specs, chasing status, and spotting hidden blockers |
| **Devon — Tech Lead** | `Team Lead` | Refine backlog, balance engineer workload, unblock technical dependencies, review work | Needs crisp acceptance criteria, dependency visibility, and realistic sprint capacity |
| **Sam — Software Engineer** | `Developer` | Focus on assigned tasks, update statuses, log effort, collaborate via comments | Distracted by noisy tools and unclear task context or changing priorities |
| **Elena — External Stakeholder / Client** | `Viewer / Client` | Monitor milestones, deliverables, roadmap progress, and high-level reports | Needs transparent read-only visibility without exposure to internal-only drafts or other orgs |

---

## 5. Product Goals & Success Metrics

### Business & Product Goals
- Deliver a realistic, end-to-end SaaS platform demonstrating senior full-stack architecture, security, RBAC, relational modeling, AI engineering, and production readiness.
- Support complete project delivery workflows without hardcoded dashboard metrics or mock backend stubs.

### Measurable Success Criteria (Post-Seed / Demo & QA Targets)
| Metric | Target | Measurement Method |
|---|---|---|
| Tenant isolation accuracy | 100% pass (0 cross-tenant leaks) | Automated multi-tenant isolation & IDOR integration test suite |
| AI structured output validity | ≥ 98% valid schema pass (including 1 automated repair pass) | AI evaluation suite against test fixtures |
| AI grounding faithfulness | 100% of cited facts & risks backed by retrieved DB records or document chunks | Grounding eval test suite & manual rubric |
| Core read API latency (P95) | < 300 ms for paginated list/detail endpoints on seeded dataset | Integration/load smoke test |
| AI planning draft turnaround | < 20 s (P95) with graceful timeout/error recovery | AI execution telemetry logs (`AIToolExecution` / `AIMessage`) |
| Critical E2E journey pass rate | 9 / 9 journeys passing in CI | Playwright E2E suite |

---

## 6. Key Assumptions, Constraints & Dependencies

### Assumptions
- Single primary PostgreSQL 16+ database with the `pgvector` extension enabled handles both transactional relational data and document embeddings cleanly at portfolio/mid-market SaaS scale.
- Users belong to one or more organizations (`OrganizationMember`), and active workspace context is always explicit per request.
- All charts, KPIs, burn-downs, and health indicators are calculated dynamically from persisted database records.
- Demo readiness is provided via an explicit, repeatable, idempotent seed script (`prisma/seed.ts`) clearly separated from runtime application code.

### Constraints
- **Architecture:** NestJS modular monolith (`apps/api`), Angular frontend (`apps/web`), Flutter mobile (`apps/mobile`, Phase 6).
- **Stack Discipline:** No extra infrastructure dependencies (e.g., Redis, Kafka, Elasticsearch, LangChain) added unless justified by concrete need and documented in `ARCHITECTURE_DECISIONS.md`.
- **Phased Execution:** Core web platform stabilizes across Phases 1–5 before Flutter mobile and production cloud rollout in Phase 6.
- **No Unfinished Facades:** Features not yet implemented are visibly labeled as `Planned` / `Unavailable` in both UI and docs rather than stubbed with mock responses.

### External Dependencies
- Google Gemini API and/or OpenAI API keys for live LLM and embedding execution.
- Docker Engine (confirmed local: `29.2.1`) for local PostgreSQL (`pgvector`) and dev SMTP service.
- GCP project (Cloud Run, Cloud SQL for PostgreSQL, Cloud Storage, Secret Manager) for Phase 6 deployment.

---

## 7. Related Documents

- [Existing Codebase Assessment](./01-existing-codebase-assessment.md)
- [Functional Requirements](./03-functional-requirements.md)
- [Non-Functional Requirements](./04-non-functional-requirements.md)
- [Roles & Permissions Matrix](./05-roles-and-permissions-matrix.md)
- [Main User Journeys](./06-user-journeys.md)
- [MVP Scope & Out-of-Scope](./07-mvp-scope.md)
