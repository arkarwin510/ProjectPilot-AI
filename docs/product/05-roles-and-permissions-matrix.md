# User Roles & Permissions Matrix

> **Version:** 1.0 (Phase 0 Proposal)  
> **Principle:** Deny by default. Backend enforcement is authoritative. UI hiding is strictly a UX convenience, never a security boundary.

---

## 1. Two-Level RBAC Model

ProjectPilot AI separates **Platform / Organization Role** from **Project Role Override**:

1. **Platform Flag (`User.isSuperAdmin`):** Reserved exclusively for platform operators (`Super Admin`). Not assignable through organization invitations. All cross-tenant read/support actions require explicit audit logging (`AuditLog`) and are never used implicitly by normal org routes.
2. **Organization Role (`OrganizationMember.role`):** Governs org-wide capabilities and baseline permissions for every member of a tenant.
3. **Project Role Override (`ProjectMember.role`):** Grants explicit membership and project-scoped authority.

### Canonical Roles

| Role Code | Display Name | Scope | Purpose |
|---|---|---|---|
| `SUPER_ADMIN` | Super Admin | Platform | Platform operator managing tenants, system health, and security audits |
| `ORG_ADMIN` | Organization Admin | Organization | Full control over org settings, members, billing/budgets, teams, and all org projects |
| `PROJECT_MANAGER` | Project Manager | Organization / Project | Plans & delivers assigned projects, manages sprints, milestones, budgets, reports, and AI plans |
| `TEAM_LEAD` | Team Lead | Project / Team | Technical execution lead: refines stories/tasks, manages sprint backlog, assigns work, resolves blockers |
| `DEVELOPER` | Developer | Project | Executes assigned tasks, updates own/assigned task states, logs time, collaborates in comments |
| `VIEWER_CLIENT` | Viewer / Client | Project | Read-only stakeholder access to approved views: overview, milestones, deliverables, roadmap, non-internal reports |

### Effective Access Resolution Algorithm

```text
1. Verify authenticated user and active organization membership (OrganizationMember.status == ACTIVE).
   - If user has isSuperAdmin == true AND hits an explicit /admin/* endpoint → allow & write AuditLog.
   - Otherwise, reject cross-org access with 404 Not Found.
2. For org-level actions (invite, org settings, team creation):
   - Evaluate permission from OrganizationMember.role.
3. For project-level actions (tasks, sprints, milestones, docs, budgets, AI tools):
   - If OrganizationMember.role == ORG_ADMIN → full project access within that org.
   - Otherwise, require explicit ProjectMember row OR TeamMember assignment to a team linked to that project.
   - Resolve effective role = explicit ProjectMember.role ?? fallback mapped from OrganizationMember.role (capped at TEAM_LEAD if assigned via team only, or DEVELOPER/VIEWER_CLIENT by membership).
   - Check required permission code against the effective role's permission set.
```

> [!IMPORTANT]
> An `OrganizationMember` with role `PROJECT_MANAGER`, `TEAM_LEAD`, `DEVELOPER`, or `VIEWER_CLIENT` **cannot access** projects they are not a member of (directly or via an assigned team). Only `ORG_ADMIN` has implicit visibility across all projects within their own organization.

---

## 2. Granular Permission Matrix

Legend: `✓` Allowed · `S` Allowed only on **assigned/owned** scope (e.g., own tasks, own time entries, assigned projects) · `E` External/non-internal view only · `—` Denied

### Platform & Organization

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `platform:orgs:read` | ✓ | — | — | — | — | — |
| `platform:audit:read` | ✓ | — | — | — | — | — |
| `org:settings:update` | — | ✓ | — | — | — | — |
| `org:members:read` | — | ✓ | ✓ | ✓ | ✓ | E |
| `org:members:invite` | — | ✓ | — | — | — | — |
| `org:members:role:update` | — | ✓ | — | — | — | — |
| `org:members:remove` | — | ✓ | — | — | — | — |
| `org:audit:read` | — | ✓ | — | — | — | — |
| `team:create` / `update` / `delete` | — | ✓ | ✓ | — | — | — |
| `team:members:manage` | — | ✓ | ✓ | S (own team) | — | — |

### Projects, Milestones & Deliverables

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `project:create` | — | ✓ | ✓ | — | — | — |
| `project:read` | — | ✓ | S | S | S | S (E) |
| `project:update` | — | ✓ | S | — | — | — |
| `project:status:transition` | — | ✓ | S (except unarchive) | — | — | — |
| `project:archive` / `restore` | — | ✓ | S (archive only) | — | — | — |
| `project:members:manage` | — | ✓ | S | — | — | — |
| `milestone:manage` | — | ✓ | S | S | — | — |
| `deliverable:manage` | — | ✓ | S | S | — | — |
| `deliverable:approve` | — | ✓ | S | — | — | S (client sign-off optional) |

### Tasks, Dependencies, Comments & Collaboration

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `task:read` | — | ✓ | S | S | S | S (E: public tasks only) |
| `task:create` | — | ✓ | S | S | S | — |
| `task:update` | — | ✓ | S | S | S (own/assigned) | — |
| `task:assign` | — | ✓ | S | S | — | — |
| `task:priority:update` | — | ✓ | S | S | — | — |
| `task:delete` | — | ✓ | S | S | — | — |
| `dependency:manage` | — | ✓ | S | S | — | — |
| `comment:create` | — | ✓ | S | S | S | S (non-internal threads) |
| `comment:delete:any` | — | ✓ | S | — | — | — |
| `discussion:manage` | — | ✓ | S | S | S (create/reply) | E (read) |
| `meeting_note:manage` | — | ✓ | S | S | S (read) | — |
| `document:read` | — | ✓ | S | S | S | S (E: non-internal) |
| `document:upload` / `delete` | — | ✓ | S | S | — | — |

### Agile, Sprints & Timeline

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `epic:manage` | — | ✓ | S | S | — | — |
| `story:manage` | — | ✓ | S | S | — | — |
| `sprint:manage` (create/edit) | — | ✓ | S | S | — | — |
| `sprint:start` / `complete` | — | ✓ | S | — | — | — |
| `timeline:reschedule` | — | ✓ | S | S | — | — |
| `workload:read` | — | ✓ | S | S | S (own only) | — |

### Budgets, Time Tracking & Reports

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `budget:read` | — | ✓ | S | — | — | — |
| `budget:manage` | — | ✓ | S | — | — | — |
| `cost_rate:read` / `manage` | — | ✓ | S (read only) | — | — | — |
| `time_entry:create` / `edit` | — | ✓ | S | S | S (own only) | — |
| `time_entry:read:all` | — | ✓ | S | S | — | — |
| `report:read` | — | ✓ | S | S | S (no budget) | S (E: status/milestones) |
| `report:export` | — | ✓ | S | S | — | S (E: status report) |

### AI Project Manager & RAG

| Permission Code | Super Admin | Org Admin | Project Manager | Team Lead | Developer | Viewer / Client |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `ai:assistant:query` | — | ✓ | S | S | S | — (opt-in later) |
| `ai:plan:generate` | — | ✓ | S | — | — | — |
| `ai:plan:approve` | — | ✓ | S | — | — | — |
| `ai:tasks:generate` | — | ✓ | S | S | — | — |
| `ai:risk:analyze` | — | ✓ | S | S | — | — |
| `ai:action:approve` | — | ✓ | S | S (task/priority only) | — | — |
| `ai:logs:read` | — | ✓ | S (own project) | — | — | — |
| `ai:config:manage` | — | ✓ | — | — | — | — |

> [!CAUTION]
> **AI Tool Privilege Rule:** An AI tool never executes with elevated "system" permissions. Every tool invocation passes the calling user's `userId`, `organizationId`, `projectId`, and resolved permission set through the exact same domain service authorization check as a manual REST request. Even after human confirmation, the backend **re-verifies** that the approving user still holds the required permission.

---

## 3. Visibility Flag for Client/External Safety

Entities exposed to `VIEWER_CLIENT` (`Task`, `Comment`, `ProjectDocument`, `Discussion`) include an `isInternal: boolean` flag (default `false` for tasks/milestones/deliverables, `true` for meeting notes and budget records). Queries executed for `VIEWER_CLIENT` always append `isInternal = false` in the backend repository layer, and budget/hourly-rate fields are stripped at the DTO serializer level.
