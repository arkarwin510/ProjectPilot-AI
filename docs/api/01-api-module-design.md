# REST API Module Design

> **Base URL:** `/api/v1`  
> **Documentation:** OpenAPI 3.1 / Swagger UI served at `/api/docs` (disabled or auth-gated in production if desired)  
> **Content Type:** `application/json` (except `multipart/form-data` uploads and file/export downloads)

---

## 1. Global API Conventions

### Authentication & Tenant Headers
- `Authorization: Bearer <jwt_access_token>` (15-min TTL)
- Refresh Cookie (Web): `pp_refresh` (`HttpOnly`, `Secure` in prod, `SameSite=Lax`, path `/api/v1/auth`)
- Refresh Body/Header (Mobile, Phase 6): Explicit client flag `X-Client-Type: mobile` allows returning rotated refresh token securely for Flutter Keychain/Keystore storage.
- `X-Organization-Id: <uuid>`: Active tenant scope required on all tenant-scoped endpoints (validated against `organization_members` on every request).
- `Idempotency-Key: <uuid>`: Required on `POST /ai/plans/:draftId/approve` and `POST /ai/actions/:executionId/approve` (and recommended on payment/export/batch actions).

### Standard Response Envelopes

**Paginated Collection Response (`200 OK`):**
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 25,
    "total": 142,
    "totalPages": 6
  }
}
```

**Error Response (`4xx` / `5xx`):**
```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "Adding this dependency would create a circular blocking chain.",
  "details": { "cycle": ["PPA-12", "PPA-15", "PPA-12"] },
  "correlationId": "req_01JXYZ...",
  "timestamp": "2026-12-20T16:30:00.000Z",
  "path": "/api/v1/projects/{projectId}/dependencies"
}
```

### Standard Status Codes
`200 OK` · `201 Created` · `204 No Content` · `400 Bad Request` (validation/domain rule) · `401 Unauthorized` · `403 Forbidden` (authenticated, missing permission) · `404 Not Found` (missing **or cross-tenant** resource) · `409 Conflict` (duplicate key, cycle, stale optimistic lock `version`, idempotency conflict) · `413 Payload Too Large` · `422 Unprocessable Entity` (AI schema validation exhaustion) · `429 Too Many Requests` · `502/504` (upstream LLM failure/timeout).

---

## 2. Module-by-Module Endpoint Catalog

All endpoints below are prefixed with `/api/v1`.

### 2.1 Health & Platform (`common/`, `database/`, `audit-logs/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/health/live` | Public | Liveness probe |
| `GET` | `/health/ready` | Public | Readiness probe (DB connectivity) |
| `GET` | `/admin/organizations` | `platform:orgs:read` | Super Admin org directory (audited) |
| `GET` | `/admin/audit-logs` | `platform:audit:read` | Platform audit stream |
| `GET` | `/audit-logs` | `org:audit:read` | Tenant-scoped audit logs (filter by actor/action/date) |

### 2.2 Auth & Users (`auth/`, `users/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Create user account + initial session |
| `POST` | `/auth/login` | Public | Authenticate credentials |
| `POST` | `/auth/refresh` | Refresh Token | Rotate refresh session + issue new access JWT |
| `POST` | `/auth/logout` | Authenticated | Revoke current refresh session |
| `POST` | `/auth/logout-all` | Authenticated | Revoke all active user sessions |
| `POST` | `/auth/password-reset/request` | Public | Send time-limited reset token (generic 200 to prevent enumeration) |
| `POST` | `/auth/password-reset/confirm` | Public | Reset password + revoke sessions |
| `GET` | `/auth/sessions` | Authenticated | List active sessions/devices |
| `DELETE` | `/auth/sessions/:sessionId` | Authenticated | Revoke specific session |
| `GET` | `/users/me` | Authenticated | Current user profile + org memberships |
| `PATCH` | `/users/me` | Authenticated | Update profile, timezone, theme |
| `PATCH` | `/users/me/password` | Authenticated | Change password (verifies current password) |

### 2.3 Organizations, Memberships & Teams (`organizations/`, `memberships/`, `teams/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/organizations` | Authenticated | List user's organizations |
| `POST` | `/organizations` | Authenticated | Create org (creator = `ORG_ADMIN`) |
| `GET` | `/organizations/current` | Org Member | Active org details & settings |
| `PATCH` | `/organizations/current` | `org:settings:update` | Update settings, AI defaults, currency |
| `GET` | `/memberships` | `org:members:read` | Paginated org members |
| `PATCH` | `/memberships/:memberId` | `org:members:role:update` | Update role, capacity, status (blocks removing last admin) |
| `DELETE` | `/memberships/:memberId` | `org:members:remove` | Remove member |
| `POST` | `/memberships/invitations` | `org:members:invite` | Send invitation email |
| `GET` | `/memberships/invitations` | `org:members:invite` | List pending/past invites |
| `POST` | `/memberships/invitations/:id/resend` | `org:members:invite` | Resend invite |
| `DELETE` | `/memberships/invitations/:id` | `org:members:invite` | Revoke invite |
| `POST` | `/memberships/invitations/accept` | Authenticated | Accept invite via token |
| `GET` / `POST` | `/teams` | `org:members:read` / `team:create` | List / create teams |
| `GET` / `PATCH` / `DELETE` | `/teams/:teamId` | Member / `team:update` / `team:delete` | Read / update / delete team |
| `POST` / `DELETE` | `/teams/:teamId/members/:userId` | `team:members:manage` | Add / remove team member |

### 2.4 Projects, Milestones, Deliverables & Documents (`projects/`, `milestones/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/projects` | `project:read` / `project:create` | Filtered/paginated project list (scoped to user access) / create |
| `GET` / `PATCH` | `/projects/:projectId` | `project:read` / `project:update` | Project detail + health indicators / update |
| `POST` | `/projects/:projectId/transition` | `project:status:transition` | Validate lifecycle transition (`PLANNING → ACTIVE → ...`) |
| `POST` | `/projects/:projectId/archive` | `project:archive` | Archive project (read-only) |
| `POST` | `/projects/:projectId/restore` | `project:restore` | Restore archived project (`ORG_ADMIN`) |
| `GET` / `POST` / `DELETE` | `/projects/:projectId/members` | `project:read` / `project:members:manage` | Manage project member overrides & allocations |
| `POST` / `DELETE` | `/projects/:projectId/teams/:teamId` | `project:members:manage` | Assign / unassign team |
| `GET` | `/projects/:projectId/activity` | `project:read` | Paginated project activity feed |
| `GET` / `POST` | `/projects/:projectId/milestones` | `project:read` / `milestone:manage` | List / create milestones |
| `PATCH` / `DELETE` | `/milestones/:milestoneId` | `milestone:manage` | Update / complete / delete milestone |
| `GET` / `POST` | `/projects/:projectId/deliverables` | `project:read` / `deliverable:manage` | List / create deliverables |
| `PATCH` / `DELETE` | `/deliverables/:deliverableId` | `deliverable:manage` / `approve` | Update / approve deliverable |
| `GET` / `POST` | `/projects/:projectId/documents` | `document:read` / `document:upload` | List / upload RAG document (Phase 5) |
| `GET` / `DELETE` | `/documents/:documentId` | `document:read` / `document:delete` | Download / delete doc + embeddings (Phase 5) |
| `POST` | `/documents/:documentId/reindex` | `document:upload` | Trigger re-indexing job (Phase 5) |

### 2.5 Tasks, Labels & Dependencies (`tasks/`, `dependencies/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/tasks/my` | Authenticated | Cross-project My Tasks view (filter status/priority/due) |
| `GET` / `POST` | `/projects/:projectId/tasks` | `task:read` / `task:create` | Filter/search/paginate tasks (kanban/list) / create |
| `GET` / `PATCH` / `DELETE` | `/tasks/:taskId` | `task:read` / `task:update` / `task:delete` | Detail (subtasks, deps, assignees) / update (checks `version`) / delete |
| `POST` | `/tasks/:taskId/move` | `task:update` | Atomic Kanban status + position update |
| `PUT` | `/tasks/:taskId/assignees` | `task:assign` | Set multi-assignees (validates project membership) |
| `GET` | `/tasks/:taskId/activity` | `task:read` | Task change history |
| `GET` / `POST` / `DELETE` | `/labels` | `org:members:read` / `team:create` | Manage org labels |
| `PUT` | `/tasks/:taskId/labels` | `task:update` | Attach/detach labels |
| `GET` / `POST` | `/projects/:projectId/dependencies` | `task:read` / `dependency:manage` | List graph / create dependency (cycle detection!) |
| `DELETE` | `/dependencies/:dependencyId` | `dependency:manage` | Remove dependency |
| `GET` | `/projects/:projectId/timeline` | `task:read` | Roadmap + Gantt tasks, milestones, dependency edges, schedule conflicts |
| `POST` | `/projects/:projectId/timeline/reschedule-preview` | `timeline:reschedule` | Compute cascade date shifts without mutating |
| `POST` | `/projects/:projectId/timeline/reschedule-apply` | `timeline:reschedule` | Apply confirmed date shifts in transaction |

### 2.6 Epics, User Stories & Sprints (`epics/`, `sprints/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/projects/:projectId/epics` | `task:read` / `epic:manage` | List (with progress rollup) / create |
| `PATCH` / `DELETE` | `/epics/:epicId` | `epic:manage` | Update / delete epic |
| `GET` / `POST` | `/projects/:projectId/stories` | `task:read` / `story:manage` | Product backlog stories |
| `PATCH` / `DELETE` | `/stories/:storyId` | `story:manage` | Update / delete story |
| `GET` / `POST` | `/projects/:projectId/sprints` | `task:read` / `sprint:manage` | List sprints / create sprint |
| `PATCH` | `/sprints/:sprintId` | `sprint:manage` | Edit goal/dates/retrospective notes |
| `PUT` | `/sprints/:sprintId/tasks` | `sprint:manage` | Add/remove tasks in sprint |
| `POST` | `/sprints/:sprintId/start` | `sprint:start` | Start sprint (enforces single active sprint) |
| `POST` | `/sprints/:sprintId/complete` | `sprint:complete` | Complete sprint + explicit carryover disposition |
| `GET` | `/sprints/:sprintId/burndown` | `report:read` | Daily ideal vs actual remaining points |
| `GET` | `/projects/:projectId/velocity` | `report:read` | Completed sprint velocity series |

### 2.7 Collaboration, Attachments & Notifications (`comments/`, `attachments/`, `notifications/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/tasks/:taskId/comments` | `task:read` / `comment:create` | Threaded comments (`@mentions` emit notifications) |
| `PATCH` / `DELETE` | `/comments/:commentId` | Author or `comment:delete:any` | Edit / delete comment |
| `GET` / `POST` | `/projects/:projectId/discussions` | `discussion:manage` / `read` | Project discussions (Phase 5) |
| `POST` | `/discussions/:discussionId/posts` | `comment:create` | Reply in discussion (Phase 5) |
| `GET` / `POST` | `/projects/:projectId/meeting-notes` | `meeting_note:manage` / `read` | Meeting notes, decisions, action items (Phase 5) |
| `POST` | `/action-items/:id/promote-task` | `task:create` | Promote action item to real task (Phase 5) |
| `POST` | `/tasks/:taskId/attachments` | `task:update` | Upload task/comment attachment (Phase 5) |
| `GET` / `DELETE` | `/attachments/:attachmentId` | `task:read` / `task:update` | Authorized download / delete (Phase 5) |
| `GET` | `/notifications` | Authenticated | Paginated user notifications + unread count |
| `PATCH` | `/notifications/:id/read` | Owner | Mark notification read |
| `POST` | `/notifications/read-all` | Authenticated | Mark all read in active org |

### 2.8 Time Tracking, Budgets & Reports (`time-tracking/`, `budgets/`, `reports/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/tasks/:taskId/time-entries` | `time_entry:read:all` or own / `create` | Log/list time entries (rolls up `actual_hours`) |
| `PATCH` / `DELETE` | `/time-entries/:id` | Owner or PM | Edit/delete entry |
| `GET` / `PUT` | `/projects/:projectId/budget` | `budget:read` / `budget:manage` | Budget summary (estimated vs actual vs forecast) |
| `POST` / `PATCH` / `DELETE` | `/budgets/:budgetId/items` | `budget:manage` | Manage budget line items |
| `GET` | `/reports/overview` | Authenticated | Live org dashboard KPIs (scoped to user access) |
| `GET` | `/reports/projects/:projectId/summary` | `report:read` | Completion, overdue, health, milestones (strips budget if unauthorized) |
| `GET` | `/reports/projects/:projectId/sprints` | `report:read` | Velocity, carryover, burndown stats |
| `GET` | `/reports/workload` | `workload:read` | Member allocation vs weekly capacity |
| `GET` | `/reports/projects/:projectId/budget` | `budget:read` | Budget utilization breakdown (Phase 5) |
| `GET` | `/reports/projects/:projectId/export` | `report:export` | Export `format=csv\|markdown\|pdf` (PDF in Phase 5) |

### 2.9 AI Project Manager (`ai/`)
| Method | Path | Permission | Purpose |
|---|---|---|---|
| `POST` | `/ai/plans/generate` | `ai:plan:generate` | Generate editable `AIPlanDraft` |
| `GET` | `/ai/plans` | `ai:plan:generate` | List drafts |
| `GET` / `PATCH` | `/ai/plans/:draftId` | `ai:plan:generate` | Inspect / edit draft JSON before commit |
| `POST` | `/ai/plans/:draftId/approve` | `ai:plan:approve` | Transactional commit (`Idempotency-Key` required) |
| `POST` | `/ai/plans/:draftId/reject` | `ai:plan:generate` | Reject draft |
| `POST` | `/ai/projects/:projectId/tasks/generate` | `ai:tasks:generate` | Propose structured tasks from brief/story |
| `POST` | `/ai/projects/:projectId/tasks/commit` | `ai:tasks:generate` + `task:create` | Save selected generated tasks (`Idempotency-Key`) |
| `POST` | `/ai/projects/:projectId/risks/analyze` | `ai:risk:analyze` | Evidence-grounded risk assessment |
| `GET` / `POST` | `/ai/conversations` | `ai:assistant:query` | List / start assistant conversations |
| `GET` | `/ai/conversations/:id` | Owner + `ai:assistant:query` | Load messages, citations & pending actions |
| `POST` | `/ai/conversations/:id/messages` | Owner + `ai:assistant:query` | Send prompt; runs authorized read tools + proposes writes |
| `POST` | `/ai/actions/:executionId/approve` | `ai:action:approve` + tool perm | Confirm & execute pending write tool (`Idempotency-Key`) |
| `POST` | `/ai/actions/:executionId/reject` | `ai:action:approve` | Reject pending action card |
| `GET` | `/ai/logs` | `ai:logs:read` | Audit & telemetry logs (tokens, cost, status) |
