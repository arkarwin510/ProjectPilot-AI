# Functional Requirements

> **ID Convention:** `FR-<DOMAIN>-<NN>`  
> **Priority (MoSCoW):** `Must` (core SaaS/MVP), `Should` (high-value v1), `Could` (nice-to-have / later phase)  
> **Phase Mapping:** P1 = Foundation, P2 = Core PM, P3 = Agile & Reporting, P4 = AI Integration, P5 = Advanced (RAG, Budgets, Notifications), P6 = Mobile & Deployment

---

## A. Authentication & Organization Management (`FR-AUTH`, `FR-ORG`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-AUTH-01 | Users can register with email, password, and display name; passwords hashed with Argon2id (or bcrypt cost ≥ 12). | Must | P1 |
| FR-AUTH-02 | Users can log in and receive a short-lived JWT access token plus a rotating, `HttpOnly`, `SameSite=Lax/Strict` refresh session cookie persisted in DB. | Must | P1 |
| FR-AUTH-03 | Users can log out of the current session or revoke all active sessions ("session management" list with device/IP/last-used metadata). | Must | P1 |
| FR-AUTH-04 | Users can request a password reset token (time-limited, single-use, stored hashed) delivered via email adapter and set a new password (invalidating existing sessions). | Must | P1 |
| FR-AUTH-05 | Users can view and update their profile (name, avatar URL, job title, timezone, theme preference, notification preferences). | Must | P1 |
| FR-ORG-01 | Authenticated users can create an organization (name, slug, description, default currency/timezone) and automatically become its `Organization Admin`. | Must | P1 |
| FR-ORG-02 | Users belonging to multiple organizations can list and switch their active organization context. | Must | P1 |
| FR-ORG-03 | Organization Admins can invite members by email with a pre-assigned org role; invites expire (default 7 days), store hashed tokens, and support accept/revoke/resend. | Must | P1 |
| FR-ORG-04 | Organization Admins can update organization settings (name, logo, default working hours/week, default currency, allowed AI providers, feature flags). | Must | P1 |
| FR-ORG-05 | All data reads and writes strictly enforce `organizationId` tenant isolation; cross-tenant identifiers return `404 Not Found` (preventing ID enumeration). | Must | P1 |

---

## B. Authorization & Roles (`FR-RBAC`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-RBAC-01 | Support 6 canonical roles: `Super Admin` (platform scope), `Organization Admin`, `Project Manager`, `Team Lead`, `Developer`, `Viewer / Client`. | Must | P1 |
| FR-RBAC-02 | Enforce granular permission codes (e.g., `project:create`, `task:assign`, `sprint:manage`, `ai:tool:execute`) via backend NestJS guards. | Must | P1 |
| FR-RBAC-03 | Support project-level membership (`ProjectMember`) with a project role override (e.g., an org `Developer` can be `Team Lead` on one project without escalating org rights). | Must | P1 |
| FR-RBAC-04 | Users cannot view or mutate projects they are not assigned to unless they hold `Organization Admin` (within their org) or `Super Admin` (explicitly audited platform access). | Must | P1 |
| FR-RBAC-05 | Organization Admins can manage member roles and suspend/remove members while preventing removal/demotion of the last `Organization Admin`. | Must | P1 |
| FR-RBAC-06 | Record security-sensitive actions (login, role change, invite, member removal, project archive, AI write approval) in immutable `AuditLog`. | Must | P1 |

---

## C. Project Management (`FR-PROJ`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-PROJ-01 | Create, view, edit, and list projects with key (e.g., `PPA`), name, description, objectives, scope summary, start/target end dates, priority, status, project manager, assigned team(s), budget amount/currency, and estimated effort hours. | Must | P2 |
| FR-PROJ-02 | Enforce valid project lifecycle transitions: `Planning → Active → On Hold → Completed → Archived` (plus `On Hold → Active`, `Active → Planning` with PM/Admin permission, and read-only enforcement once `Archived` unless restored by Org Admin). | Must | P2 |
| FR-PROJ-03 | Manage project members (add/remove/change project role) and team assignments. | Must | P2 |
| FR-PROJ-04 | Create, edit, reorder, complete, and delete **milestones** with title, description, due date, owner, status, and linked tasks/deliverables. | Must | P2 |
| FR-PROJ-05 | Track **deliverables** (scoped as dedicated records or typed milestone deliverables linked to milestones with acceptance status: `Draft`, `In Progress`, `Submitted`, `Approved`). | Should | P2 |
| FR-PROJ-06 | Compute real-time **project health indicator** (`On Track`, `At Risk`, `Critical`) transparently from overdue task ratio, blocked tasks, milestone slips, and budget variance. | Must | P2 |
| FR-PROJ-07 | Maintain project activity history feed showing state changes, member edits, tasks, milestones, comments, and approved AI actions. | Must | P2 |
| FR-PROJ-08 | Upload, version/replace, list, download, and delete **project documents** (PDF, Markdown, TXT, DOCX) with metadata and indexing status for RAG. | Should | P5 |

---

## D. Task Management (`FR-TASK`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-TASK-01 | Create, view, edit, archive/delete tasks with sequential project key (`PPA-123`), title, description, type (`Task`, `Bug`, `Feature`, `Chore`), acceptance criteria, status, priority (`Low`, `Medium`, `High`, `Critical`), due date, start date, estimated hours, actual hours, story points, and optional parent task (subtasks) or user story. | Must | P2 |
| FR-TASK-02 | Support task statuses: `Backlog`, `To Do`, `In Progress`, `In Review`, `Done`, `Blocked`, `Cancelled` with board ordering (`position`). | Must | P2 |
| FR-TASK-03 | Support multi-assignee task assignments (`TaskAssignee`) restricted to members with access to the project. | Must | P2 |
| FR-TASK-04 | Support organization/project **labels & categories** (`Label` + `TaskLabel`) with color coding and multi-label filtering. | Must | P2 |
| FR-TASK-05 | Support **task dependencies** (`blocks` / `is_blocked_by`, `relates_to`, `duplicates`, plus finish-to-start scheduling semantics) with **cycle detection** rejecting circular blocking chains. | Must | P2 |
| FR-TASK-06 | Support nested **subtasks** (parent-child self-relation, max depth 2 for clarity) displaying subtask completion progress on parent cards. | Must | P2 |
| FR-TASK-07 | Support threaded **task comments** with edit/delete (author or admin), `@mentions` triggering notifications, and activity timestamps. | Must | P2 |
| FR-TASK-08 | Support file **attachments** on tasks (and comments) with MIME/size validation and signed/authorized download endpoints. | Should | P5 |
| FR-TASK-09 | Provide Kanban board view (drag-and-drop status/order updates persisted via API), table/list view with filtering, sorting, search, pagination, and a cross-project **My Tasks** workspace. | Must | P2 |
| FR-TASK-10 | Record task-level activity history (status, priority, assignee, estimate, due-date changes). | Must | P2 |

---

## E. Agile & Sprint Management (`FR-AGILE`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-AGILE-01 | Manage **Epics** (title, description, color, target dates, status, owner) and aggregate progress from linked stories/tasks. | Must | P3 |
| FR-AGILE-02 | Manage **User Stories** (title, "As a / I want / So that" statement, acceptance criteria, story points, priority, status, epic link, linked implementation tasks). | Must | P3 |
| FR-AGILE-03 | Provide **Product Backlog** view allowing prioritization, story-point estimation, filtering by epic/label/assignee, and moving items into sprints. | Must | P3 |
| FR-AGILE-04 | Create, edit, **start**, and **complete** **Sprints** (name, goal, start/end dates, status: `Planned`, `Active`, `Completed`). Enforce single active sprint per project by default (configurable warning/policy). | Must | P3 |
| FR-AGILE-05 | On sprint completion, require explicit disposition of unfinished tasks (`Move to Backlog` or `Move to Next Planned Sprint`) inside a DB transaction; record completed points snapshot. | Must | P3 |
| FR-AGILE-06 | Compute **Sprint Velocity** across completed sprints and **Burndown Chart** series (ideal vs remaining story points/hours per day) directly from persisted sprint/task history snapshots. | Must | P3 |
| FR-AGILE-07 | Capture **Sprint Retrospective** notes (`Went Well`, `To Improve`, `Action Items`) convertible into backlog tasks. | Should | P3 |

---

## F. Project Planning & Timeline (`FR-PLAN`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-PLAN-01 | Provide a **Project Roadmap** view showing epics, phases, and milestones across months/quarters. | Must | P3 |
| FR-PLAN-02 | Provide a **Gantt-style Timeline** displaying tasks, milestones, date bars, and dependency arrows. | Must | P3 |
| FR-PLAN-03 | Detect and flag schedule conflicts when a task's start date precedes an unfinished blocking dependency's end date, and offer an explicit PM-confirmed cascade reschedule preview. | Must | P3 |
| FR-PLAN-04 | Highlight approaching deadlines (configurable window, default 7 days) and overdue tasks/milestones. | Must | P3 |
| FR-PLAN-05 | Provide **Resource Allocation & Workload** overview calculating assigned hours/story points vs member weekly capacity across projects within a date window. | Must | P3 |

---

## G. Team Collaboration (`FR-COLLAB`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-COLLAB-01 | Manage **Teams** within an organization (name, description, lead, members) and assign teams to projects. | Must | P2 |
| FR-COLLAB-02 | Provide project **Discussions** (threaded topic posts pinned/unpinned, searchable). | Should | P5 |
| FR-COLLAB-03 | Support **Meeting Notes** linked to a project with structured **Decisions** and **Action Items** (action items can be promoted to real tasks with one click). | Should | P5 |
| FR-COLLAB-04 | Generate in-app **Notifications** for mentions, task assignments, status changes on watched tasks, sprint start/complete, milestone approaching/overdue, org invites, and AI approval requests. | Must | P2 (basic) / P5 (full prefs) |
| FR-COLLAB-05 | Provide real-time/paginated organization and project **Activity Feeds**. | Must | P2 |
| FR-COLLAB-06 | Mark notifications as read individually or in bulk, with unread badge count. | Must | P2 |

---

## H. Budget & Resource Management (`FR-BUDGET`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-BUDGET-01 | Configure a **Project Budget** (total approved budget, currency, contingency %, optional category lines: Engineering, Design, Infrastructure, QA, Contingency). | Should | P5 |
| FR-BUDGET-02 | Configure member hourly cost rate (org-admin/PM restricted visibility; never exposed to `Developer` or `Viewer / Client` unless explicitly granted). | Should | P5 |
| FR-BUDGET-03 | Record **Time Entries** against tasks (user, date, duration hours, billable flag, note; edit/delete with approval lock option). Updating/creating time entries recalculates task actual effort automatically. | Must | P5 (basic actual hours in P2) |
| FR-BUDGET-04 | Calculate and clearly separate **Estimated Cost** (estimated hours × rate + planned non-labor lines) vs **Actual Cost** (logged time × rate + recorded expenses) and **Budget Utilization %**. | Should | P5 |
| FR-BUDGET-05 | Trigger budget warning indicators when utilization exceeds configurable thresholds (e.g., 80% warning, 100% critical) or projected burn exceeds total budget. | Should | P5 |

---

## I. Reporting & Analytics (`FR-REPORT`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-REPORT-01 | Organization **Overview Dashboard**: active projects, health breakdown, overdue tasks, upcoming milestones, sprint summary, recent activity — 100% DB-computed. | Must | P2 |
| FR-REPORT-02 | Project **Progress & Task Completion** metrics (completion %, status distribution, priority distribution, overdue count). | Must | P3 |
| FR-REPORT-03 | **Sprint Performance** report (velocity trend, planned vs completed points, burndown, carryover rate). | Must | P3 |
| FR-REPORT-04 | **Team Workload** report (hours/points allocated vs capacity per member, overload detection). | Must | P3 |
| FR-REPORT-05 | **Milestone Completion & Schedule Variance** report. | Must | P3 |
| FR-REPORT-06 | **Budget Utilization** report (planned vs actual vs forecast by category/project). | Should | P5 |
| FR-REPORT-07 | **Activity & Exportable Weekly Status Report** (export JSON/CSV/Markdown/printable PDF view). | Should | P3 (CSV/MD) / P5 (PDF) |

---

## J. AI Project Manager & RAG (`FR-AI`, `FR-RAG`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-AI-01 | Provider-agnostic AI service supporting **Google Gemini** and **OpenAI** via config/org preference without changing business logic. | Must | P4 |
| FR-AI-02 | **Project Plan Generation:** Given description, objectives, tech stack, timeline, and team size, generate schema-validated scope, objectives, deliverables, phases, epics, user stories, tasks, dependencies, effort estimates, milestones, and initial risks as an editable draft (`AIPlanDraft`). | Must | P4 |
| FR-AI-03 | PM can review, edit, add/remove items, and explicitly **approve** a generated plan to persist entities atomically inside a single DB transaction (idempotent). | Must | P4 |
| FR-AI-04 | **Task Generation:** Convert requirements or a user story into structured tasks (title, description, acceptance criteria, priority, estimated hours, dependencies, required skills) with review-before-save. | Must | P4 |
| FR-AI-05 | **Project Risk Analysis:** Fetch real DB facts (overdue tasks, blocked tasks, incomplete dependencies, sprint pace, approaching deadlines, member workload, milestone variance) and produce structured risks citing exact entity IDs/keys, evidence metrics, severity/likelihood, and actionable mitigations. No invented facts. | Must | P4 |
| FR-AI-06 | **AI Project Assistant:** Conversational Q&A backed by predefined, authorized read tools (status, overdue tasks, sprint blockers, workload, milestones, weekly report draft) scoped strictly to the caller's authorized org/project access. | Must | P4 |
| FR-AI-07 | **AI Workflow Automation:** Support controlled write tools (`create_task`, `assign_task`, `update_task_priority`, `generate_sprint_plan`, `prepare_project_report`, `create_milestone`). Sensitive/mutating actions create a pending **Action Confirmation** card requiring explicit human approval before executing. | Must | P4 |
| FR-AI-08 | **AI Audit & Safety:** Persist `AIConversation`, `AIMessage`, and `AIToolExecution` (prompt version, provider, model, token usage, latency, validated input/output, actor, approval status, idempotency key, error). Never execute LLM-generated SQL. | Must | P4 |
| FR-AI-09 | Handle provider timeouts, rate limits (429), malformed JSON (1 bounded repair retry), and outages with clear user-facing errors and fallback messaging. | Must | P4 |
| FR-RAG-01 | Upload project documents, extract text (PDF/MD/TXT/DOCX), split into overlapping chunks with section metadata, generate embeddings, and store in `DocumentEmbedding` (`pgvector`). | Should | P5 |
| FR-RAG-02 | Retrieve top-k relevant document chunks strictly filtered by `organization_id` and authorized `project_id`, combine with relational context, and attach source citations (document name, page/section, excerpt reference) to AI responses. | Should | P5 |
| FR-RAG-03 | Re-index or delete embeddings cleanly when a document is updated or deleted (no stale/orphaned vectors). | Should | P5 |

---

## K. Mobile & Platform (`FR-MOB`, `FR-OPS`)

| ID | Requirement | Priority | Phase |
|---|---|---|---|
| FR-MOB-01 | Flutter mobile app consuming the same `/api/v1` endpoints: auth, org switch, overview, My Tasks, task detail/status/comments, notifications, AI assistant read queries & approval actions. | Could | P6 |
| FR-MOB-02 | Push notifications (FCM) for high-priority events (mentions, assignments, AI approval requests). | Could | P6 |
| FR-OPS-01 | Health endpoints (`/health/live`, `/health/ready`) checking API process and PostgreSQL connectivity. | Must | P1 |
| FR-OPS-02 | Automated CI/CD via GitHub Actions (lint, typecheck, unit/integration/AI-eval tests, Docker build, E2E smoke). | Must | P1–P6 |
