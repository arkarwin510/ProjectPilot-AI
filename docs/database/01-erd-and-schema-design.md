# Database ERD & Schema Design

> **Engine:** PostgreSQL 16+ with `pgvector` and `pgcrypto` extensions  
> **ORM:** Prisma ORM (with SQL migration files for RLS policies, partial indexes, and `vector` HNSW indexes)  
> **Primary Keys:** UUID v4 (or UUIDv7 when generating app-side for B-tree locality)  
> **Timestamps:** `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ` on mutable entities; `deleted_at TIMESTAMPTZ` only where soft-delete/archiving is explicitly specified.

---

## 1. Design Principles

1. **Strict Tenant Ownership:** Every tenant-scoped table carries `organization_id UUID NOT NULL`. Combined with composite unique constraints `(id, organization_id)` and composite foreign keys where appropriate, PostgreSQL physically prevents cross-tenant references even if application code has a bug.
2. **Defense-in-Depth Row-Level Security (RLS):** Tenant-scoped tables enable `ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` using `current_setting('app.current_org_id', true)::uuid`.
3. **No Duplicate / Redundant Tables:**
   - Use enum `OrgRole` / `ProjectRole` rather than an unnecessary dynamic `ProjectRole` lookup table for v1's fixed 6-role RBAC (documented rationale below; table can be introduced later if custom roles are requested).
   - Store `Task.sprintId` nullable? **No — use `SprintTask` join table** only if preserving historical sprint membership across carryovers (e.g., `Sprint 1: CARRIED_OVER`, `Sprint 2: COMPLETED`) so Velocity and Sprint History stay exact!
   - Separate `ProjectBudget` (summary/policy) from `BudgetLineItem` (category breakdown) and `TimeEntry` (actual labor logs) so estimated vs actual costs never collide.
4. **Vector Storage in PostgreSQL (`pgvector`):** `DocumentEmbedding` stores `embedding vector(1536)` (configurable at migration time to match the chosen embedding model, e.g., `text-embedding-3-small` 1536d or Gemini `text-embedding-004` 768d — see Section 6 on multi-provider dimension strategy!).

---

## 2. Entity-Relationship Diagram (Mermaid)

### 2.1 Identity, Tenancy, Teams & Projects

```mermaid
erDiagram
    User ||--o{ RefreshSession : "owns"
    User ||--o{ PasswordResetToken : "requests"
    User ||--o{ OrganizationMember : "joins"
    User ||--o{ TeamMember : "belongs_to"
    User ||--o{ ProjectMember : "assigned_to"
    User ||--o{ Notification : "receives"
    User ||--o{ AuditLog : "acts_in"

    Organization ||--o{ OrganizationMember : "has"
    Organization ||--o{ OrganizationInvitation : "sends"
    Organization ||--o{ Team : "contains"
    Organization ||--o{ Project : "owns"
    Organization ||--o{ Label : "defines"
    Organization ||--o{ AuditLog : "scopes"
    Organization ||--o{ ActivityLog : "scopes"

    Team ||--o{ TeamMember : "has"
    Team ||--o{ ProjectTeam : "assigned_to"
    Project ||--o{ ProjectTeam : "includes"
    Project ||--o{ ProjectMember : "has"
    Project ||--o{ Milestone : "tracks"
    Milestone ||--o{ Deliverable : "contains"
    Project ||--o{ ProjectBudget : "allocates"
    ProjectBudget ||--o{ BudgetLineItem : "breaks_down"
```

### 2.2 Agile, Tasks, Collaboration & Reporting

```mermaid
erDiagram
    Project ||--o{ Epic : "organizes"
    Epic ||--o{ UserStory : "contains"
    Project ||--o{ UserStory : "scopes"
    UserStory ||--o{ Task : "decomposes_into"
    Project ||--o{ Task : "contains"
    Milestone ||--o{ Task : "targets"
    Task ||--o{ Task : "subtasks"
    Task ||--o{ TaskAssignee : "assigned"
    User ||--o{ TaskAssignee : "works_on"
    Task ||--o{ TaskLabel : "tagged"
    Label ||--o{ TaskLabel : "applied_to"
    Task ||--o{ TaskDependency : "source_task"
    Task ||--o{ TaskDependency : "target_task"
    Task ||--o{ TaskComment : "has"
    Task ||--o{ TimeEntry : "logs"
    User ||--o{ TimeEntry : "records"

    Project ||--o{ Sprint : "runs"
    Sprint ||--o{ SprintTask : "tracks"
    Task ||--o{ SprintTask : "included_in"
    Sprint ||--o{ SprintSnapshot : "daily_burndown"

    Project ||--o{ Discussion : "hosts"
    Discussion ||--o{ DiscussionPost : "threads"
    Project ||--o{ MeetingNote : "records"
    MeetingNote ||--o{ Decision : "captures"
    MeetingNote ||--o{ ActionItem : "yields"
    Task ||--o| ActionItem : "promoted_from"
    Project ||--o{ Attachment : "stores"
```

### 2.3 AI Project Manager, Documents & RAG

```mermaid
erDiagram
    Project ||--o{ AIPlanDraft : "generates_or_targets"
    Organization ||--o{ AIConversation : "scopes"
    Project ||--o{ AIConversation : "contextualizes"
    User ||--o{ AIConversation : "owns"
    AIConversation ||--o{ AIMessage : "contains"
    AIConversation ||--o{ AIToolExecution : "records"
    AIMessage ||--o{ AIToolExecution : "triggers"

    Project ||--o{ ProjectDocument : "stores"
    ProjectDocument ||--o{ DocumentEmbedding : "chunked_into"
    Organization ||--o{ DocumentEmbedding : "isolates"
```

---

## 3. Core Enums & State Machines

| Enum | Values | Notes |
|---|---|---|
| `OrgRole` | `ORG_ADMIN`, `PROJECT_MANAGER`, `TEAM_LEAD`, `DEVELOPER`, `VIEWER_CLIENT` | `SUPER_ADMIN` lives on `User.isSuperAdmin` boolean (never selectable in org invites) |
| `MemberStatus` | `ACTIVE`, `SUSPENDED`, `REMOVED` | Preserves history on removal |
| `InvitationStatus` | `PENDING`, `ACCEPTED`, `EXPIRED`, `REVOKED` | Single-use invite lifecycle |
| `ProjectStatus` | `PLANNING`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED` | Enforced transition graph in service |
| `Priority` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` | Shared across projects, stories, tasks |
| `TaskType` | `TASK`, `BUG`, `FEATURE`, `CHORE` | Classification |
| `TaskStatus` | `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `BLOCKED`, `CANCELLED` | Kanban column mapping |
| `DependencyType` | `BLOCKS`, `RELATES_TO`, `DUPLICATES` | DAG cycle detection enforced strictly on `BLOCKS` |
| `SprintStatus` | `PLANNED`, `ACTIVE`, `COMPLETED` | Single `ACTIVE` sprint per project (partial unique index) |
| `SprintTaskOutcome` | `COMMITTED`, `ADDED_MID_SPRINT`, `COMPLETED`, `CARRIED_OVER`, `REMOVED` | Preserves honest velocity math |
| `MilestoneStatus` | `PLANNED`, `IN_PROGRESS`, `COMPLETED`, `MISSED` | Computed warnings when overdue |
| `DeliverableStatus` | `DRAFT`, `IN_PROGRESS`, `SUBMITTED`, `APPROVED` | Linked to milestone |
| `DocumentStatus` | `UPLOADED`, `PROCESSING`, `INDEXED`, `FAILED` | Async/worker RAG pipeline state |
| `AIPlanDraftStatus` | `DRAFT`, `APPROVED`, `REJECTED`, `SUPERSEDED` | Human-reviewed plan before commit |
| `AIToolStatus` | `PENDING_APPROVAL`, `APPROVED`, `EXECUTED`, `REJECTED`, `FAILED` | Human-in-the-loop gate |

### Project & Task Lifecycle State Machines

```mermaid
stateDiagram-v2
    [*] --> PLANNING
    PLANNING --> ACTIVE
    ACTIVE --> ON_HOLD
    ON_HOLD --> ACTIVE
    ACTIVE --> COMPLETED
    ON_HOLD --> COMPLETED
    COMPLETED --> ARCHIVED
    ACTIVE --> ARCHIVED
    ARCHIVED --> ACTIVE : Org Admin restore only
```

---

## 4. Entity Catalog (Keys, Constraints, Indexes & Cascades)

> Abbreviation notes: `PK` = Primary Key, `FK` = Foreign Key, `UQ` = Unique Constraint, `IX` = Index, `OD` = On Delete rule.

### 4.1 Identity & Multi-Tenancy

| Table | Key Columns | Constraints & Indexes | Cascade Policy |
|---|---|---|---|
| `users` | `id (PK)`, `email`, `password_hash`, `full_name`, `avatar_url`, `job_title`, `timezone`, `theme`, `is_super_admin`, `email_verified_at`, `deleted_at` | `UQ(lower(email))`; `IX(is_super_admin)` | Soft-delete preferred (`deleted_at`); anonymize PII on GDPR erasure |
| `refresh_sessions` | `id (PK)`, `user_id (FK)`, `token_hash`, `family_id`, `device_label`, `ip_address`, `user_agent`, `expires_at`, `revoked_at`, `last_used_at` | `UQ(token_hash)`; `IX(user_id, revoked_at)`; `IX(family_id)` | `user_id`: `CASCADE` |
| `password_reset_tokens` | `id (PK)`, `user_id (FK)`, `token_hash`, `expires_at`, `used_at` | `UQ(token_hash)`; `IX(user_id, expires_at)` | `user_id`: `CASCADE` |
| `organizations` | `id (PK)`, `name`, `slug`, `description`, `logo_url`, `default_currency`, `default_timezone`, `weekly_work_hours`, `ai_provider`, `ai_monthly_token_limit`, `settings_json`, `deleted_at` | `UQ(slug)`; `IX(deleted_at)` | Soft-delete/archive org |
| `organization_members` | `id (PK)`, `organization_id (FK)`, `user_id (FK)`, `role (OrgRole)`, `hourly_cost_rate (numeric 12,2 NULL)`, `weekly_capacity_hours (numeric 5,2)`, `status (MemberStatus)`, `joined_at` | `UQ(organization_id, user_id)`; `IX(organization_id, role, status)` | `organization_id`: `CASCADE`; `user_id`: `RESTRICT` |
| `organization_invitations` | `id (PK)`, `organization_id (FK)`, `email`, `role (OrgRole)`, `token_hash`, `invited_by_id (FK)`, `status`, `expires_at`, `accepted_at` | `UQ(token_hash)`; partial `UQ(organization_id, lower(email)) WHERE status = 'PENDING'`; `IX(organization_id, status)` | `organization_id`: `CASCADE` |
| `teams` | `id (PK)`, `organization_id (FK)`, `name`, `description`, `lead_user_id (FK NULL)` | `UQ(organization_id, name)`; `IX(organization_id)` | `organization_id`: `CASCADE` |
| `team_members` | `id (PK)`, `organization_id (FK)`, `team_id (FK)`, `user_id (FK)`, `created_at` | `UQ(team_id, user_id)`; `IX(organization_id, user_id)` | `team_id`: `CASCADE`; `user_id`: `CASCADE` |

### 4.2 Projects, Milestones & Budgets

| Table | Key Columns | Constraints & Indexes | Cascade Policy |
|---|---|---|---|
| `projects` | `id (PK)`, `organization_id (FK)`, `key (varchar 12)`, `name`, `description`, `objectives`, `scope_summary`, `status (ProjectStatus)`, `priority`, `start_date`, `end_date`, `manager_id (FK)`, `estimated_effort_hours`, `task_seq_counter`, `archived_at` | `UQ(id, organization_id)` (for composite FKs); `UQ(organization_id, key)`; `IX(organization_id, status, priority)`; `CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)` | `organization_id`: `RESTRICT` (explicit purge job only) |
| `project_members` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `user_id (FK)`, `role (OrgRole)`, `allocation_percent (int 0..100)`, `joined_at` | `UQ(project_id, user_id)`; `IX(organization_id, user_id)`; composite FK `(project_id, organization_id)` | `project_id`: `CASCADE` |
| `project_teams` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `team_id (FK)` | `UQ(project_id, team_id)`; `IX(organization_id, team_id)` | `project_id` / `team_id`: `CASCADE` |
| `milestones` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `title`, `description`, `owner_id (FK NULL)`, `due_date`, `completed_at`, `status`, `position` | `IX(organization_id, project_id, due_date)`; `IX(project_id, status)` | `project_id`: `CASCADE` |
| `deliverables` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `milestone_id (FK NULL)`, `title`, `description`, `acceptance_criteria`, `status`, `due_date`, `is_internal` | `IX(organization_id, project_id, milestone_id)` | `project_id`: `CASCADE`; `milestone_id`: `SET NULL` |
| `project_budgets` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `total_budget (numeric 14,2)`, `currency (char 3)`, `contingency_percent (numeric 5,2)`, `warning_threshold_percent (int DEFAULT 80)`, `notes` | `UQ(project_id)`; `IX(organization_id)` | `project_id`: `CASCADE` |
| `budget_line_items` | `id (PK)`, `organization_id (FK)`, `budget_id (FK)`, `category`, `label`, `estimated_amount (numeric 14,2)`, `actual_non_labor_amount (numeric 14,2)`, `notes` | `IX(budget_id, category)` | `budget_id`: `CASCADE` |
| `time_entries` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `task_id (FK)`, `user_id (FK)`, `work_date (date)`, `hours (numeric 6,2)`, `is_billable (bool)`, `hourly_rate_snapshot (numeric 12,2 NULL)`, `note` | `CHECK (hours > 0 AND hours <= 24)`; `IX(organization_id, project_id, work_date)`; `IX(task_id)`; `IX(user_id, work_date)` | `task_id`: `CASCADE`; `user_id`: `RESTRICT` |

> **Cost Calculation Integrity:** `hourly_rate_snapshot` freezes the rate applicable when a time entry is logged (visible only to `ORG_ADMIN` / `PROJECT_MANAGER`), so changing a member's future rate never retroactively corrupts historical project costs.

### 4.3 Agile, Tasks & Dependencies

| Table | Key Columns | Constraints & Indexes | Cascade Policy |
|---|---|---|---|
| `epics` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `title`, `description`, `color`, `status`, `owner_id (FK NULL)`, `start_date`, `target_date`, `position` | `IX(organization_id, project_id, status)` | `project_id`: `CASCADE` |
| `user_stories` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `epic_id (FK NULL)`, `story_key`, `title`, `narrative`, `acceptance_criteria`, `story_points`, `priority`, `status`, `is_internal` | `UQ(project_id, story_key)`; `IX(organization_id, project_id, epic_id)` | `project_id`: `CASCADE`; `epic_id`: `SET NULL` |
| `tasks` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `user_story_id (FK NULL)`, `milestone_id (FK NULL)`, `parent_task_id (FK NULL)`, `task_key`, `title`, `description`, `acceptance_criteria`, `type`, `status`, `priority`, `start_date`, `due_date`, `completed_at`, `estimated_hours`, `actual_hours`, `story_points`, `position`, `is_internal`, `version`, `created_by_id (FK)`, `deleted_at` | `UQ(project_id, task_key)`; `IX(organization_id, project_id, status, position)`; `IX(organization_id, due_date, status)`; `IX(parent_task_id)`; `IX(milestone_id)`; `GIN` full-text index on `(title, description)` | `project_id`: `CASCADE`; `parent_task_id`: `CASCADE`; `user_story_id`/`milestone_id`: `SET NULL` |
| `task_assignees` | `id (PK)`, `organization_id (FK)`, `task_id (FK)`, `user_id (FK)`, `assigned_by_id (FK)`, `assigned_at` | `UQ(task_id, user_id)`; `IX(organization_id, user_id)` (powers **My Tasks**) | `task_id`: `CASCADE` |
| `labels` | `id (PK)`, `organization_id (FK)`, `name`, `color_hex` | `UQ(organization_id, lower(name))` | `organization_id`: `CASCADE` |
| `task_labels` | `task_id (FK)`, `label_id (FK)`, `organization_id (FK)` | `PK(task_id, label_id)`; `IX(organization_id, label_id)` | `CASCADE` |
| `task_dependencies` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `source_task_id (FK)`, `target_task_id (FK)`, `type (DependencyType)`, `lag_days (int DEFAULT 0)` | `UQ(source_task_id, target_task_id, type)`; `CHECK (source_task_id <> target_task_id)`; `IX(project_id, target_task_id)` | `CASCADE` on tasks |
| `sprints` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `name`, `goal`, `start_date`, `end_date`, `status (SprintStatus)`, `committed_points`, `completed_points`, `retro_went_well`, `retro_to_improve`, `retro_action_items`, `started_at`, `completed_at` | partial `UQ(project_id) WHERE status = 'ACTIVE'`; `IX(organization_id, project_id, status)` | `project_id`: `CASCADE` |
| `sprint_tasks` | `id (PK)`, `organization_id (FK)`, `sprint_id (FK)`, `task_id (FK)`, `outcome (SprintTaskOutcome)`, `points_snapshot`, `added_at`, `resolved_at` | `UQ(sprint_id, task_id)`; `IX(task_id)`; `IX(sprint_id, outcome)` | `sprint_id` / `task_id`: `CASCADE` |
| `sprint_snapshots` | `id (PK)`, `organization_id (FK)`, `sprint_id (FK)`, `snapshot_date (date)`, `remaining_points`, `completed_points`, `remaining_hours`, `scope_total_points` | `UQ(sprint_id, snapshot_date)` | `sprint_id`: `CASCADE` |

### 4.4 Collaboration, Notifications, Files & Audit

| Table | Key Columns | Constraints & Indexes | Cascade Policy |
|---|---|---|---|
| `task_comments` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `task_id (FK)`, `author_id (FK)`, `parent_comment_id (FK NULL)`, `body_md`, `is_internal`, `edited_at`, `deleted_at` | `IX(task_id, created_at)`; `IX(organization_id, project_id)` | `task_id`: `CASCADE` |
| `discussions` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `author_id (FK)`, `title`, `body_md`, `is_pinned`, `is_internal` | `IX(organization_id, project_id, is_pinned, created_at)` | `project_id`: `CASCADE` |
| `discussion_posts` | `id (PK)`, `organization_id (FK)`, `discussion_id (FK)`, `author_id (FK)`, `body_md`, `edited_at`, `deleted_at` | `IX(discussion_id, created_at)` | `discussion_id`: `CASCADE` |
| `meeting_notes` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `title`, `meeting_date`, `attendee_ids (uuid[])`, `notes_md`, `created_by_id (FK)` | `IX(organization_id, project_id, meeting_date)` | `project_id`: `CASCADE` |
| `decisions` | `id (PK)`, `organization_id (FK)`, `meeting_note_id (FK)`, `title`, `rationale`, `decided_by_id (FK NULL)` | `IX(meeting_note_id)` | `meeting_note_id`: `CASCADE` |
| `action_items` | `id (PK)`, `organization_id (FK)`, `meeting_note_id (FK)`, `description`, `owner_id (FK NULL)`, `due_date`, `status`, `promoted_task_id (FK NULL)` | `UQ(promoted_task_id)`; `IX(meeting_note_id)` | `meeting_note_id`: `CASCADE`; `promoted_task_id`: `SET NULL` |
| `attachments` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `task_id (FK NULL)`, `comment_id (FK NULL)`, `uploaded_by_id (FK)`, `original_filename`, `storage_key`, `mime_type`, `size_bytes`, `sha256_checksum` | `UQ(storage_key)`; `IX(organization_id, project_id, task_id)` | `project_id`: `CASCADE` |
| `notifications` | `id (PK)`, `organization_id (FK)`, `user_id (FK)`, `type`, `title`, `body`, `entity_type`, `entity_id`, `read_at`, `created_at` | `IX(user_id, organization_id, read_at, created_at DESC)` | `user_id`: `CASCADE` |
| `activity_logs` | `id (PK)`, `organization_id (FK)`, `project_id (FK NULL)`, `actor_id (FK NULL)`, `entity_type`, `entity_id`, `action`, `metadata_json`, `created_at` | `IX(organization_id, project_id, created_at DESC)`; `IX(entity_type, entity_id)` | Append-only |
| `audit_logs` | `id (PK)`, `organization_id (FK NULL)`, `actor_id (FK NULL)`, `action`, `target_type`, `target_id`, `ip_address`, `user_agent`, `correlation_id`, `changes_json`, `created_at` | `IX(organization_id, created_at DESC)`; `IX(actor_id, created_at DESC)`; `IX(action)` | Immutable append-only (no UPDATE/DELETE grants to app role) |
| `outbox_events` | `id (PK)`, `organization_id (FK)`, `event_type`, `payload_json`, `status`, `attempts`, `available_at`, `processed_at`, `last_error` | `IX(status, available_at)` | Enables DB-backed background jobs without Redis ([ADR-011](../../ARCHITECTURE_DECISIONS.md#adr-011-db-backed-outbox-and-in-process-worker-before-redis)) |

### 4.5 AI Project Manager & RAG

| Table | Key Columns | Constraints & Indexes | Cascade Policy |
|---|---|---|---|
| `project_documents` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `uploaded_by_id (FK)`, `title`, `original_filename`, `storage_key`, `mime_type`, `size_bytes`, `sha256_checksum`, `version`, `is_internal`, `status (DocumentStatus)`, `page_count`, `chunk_count`, `embedding_provider`, `embedding_model`, `error_message`, `indexed_at` | `UQ(storage_key)`; `IX(organization_id, project_id, status)` | `project_id`: `CASCADE` |
| `document_embeddings` | `id (PK)`, `organization_id (FK)`, `project_id (FK)`, `document_id (FK)`, `chunk_index`, `content_text`, `page_number`, `section_title`, `token_count`, `embedding_model`, `embedding vector(1536)` | `UQ(document_id, chunk_index)`; `IX(organization_id, project_id, document_id)`; **HNSW** `USING hnsw (embedding vector_cosine_ops) WHERE ...` + `GIN` FTS index on `content_text` (hybrid search!) | `document_id`: `CASCADE` (zero orphan vectors) |
| `ai_plan_drafts` | `id (PK)`, `organization_id (FK)`, `created_project_id (FK NULL)`, `created_by_id (FK)`, `input_brief_json`, `generated_plan_json`, `edited_plan_json`, `status (AIPlanDraftStatus)`, `provider`, `model`, `prompt_version`, `idempotency_key`, `approved_by_id (FK NULL)`, `approved_at` | `UQ(organization_id, idempotency_key)`; `IX(organization_id, status, created_at DESC)` | `created_by_id`: `RESTRICT` |
| `ai_conversations` | `id (PK)`, `organization_id (FK)`, `project_id (FK NULL)`, `user_id (FK)`, `title`, `last_message_at` | `IX(organization_id, user_id, last_message_at DESC)`; `IX(project_id)` | `user_id`: `CASCADE`; `project_id`: `SET NULL` |
| `ai_messages` | `id (PK)`, `organization_id (FK)`, `conversation_id (FK)`, `role (USER/ASSISTANT/TOOL)`, `content_text`, `structured_json`, `citations_json`, `provider`, `model`, `prompt_version`, `input_tokens`, `output_tokens`, `estimated_cost_usd`, `latency_ms`, `created_at` | `IX(conversation_id, created_at)` | `conversation_id`: `CASCADE` |
| `ai_tool_executions` | `id (PK)`, `organization_id (FK)`, `project_id (FK NULL)`, `conversation_id (FK NULL)`, `message_id (FK NULL)`, `requested_by_id (FK)`, `approved_by_id (FK NULL)`, `tool_name`, `requires_approval`, `status (AIToolStatus)`, `validated_input_json`, `result_summary_json`, `error_code`, `error_message`, `idempotency_key`, `executed_at`, `expires_at` | `UQ(organization_id, idempotency_key)`; `IX(organization_id, status, created_at DESC)`; `IX(project_id, tool_name)` | Immutable record once `EXECUTED`/`REJECTED` |

---

## 5. Multi-Tenant Isolation & PostgreSQL RLS Strategy

1. Every authenticated request opens a short-lived Prisma transaction (or scoped Prisma client extension) executing:
   ```sql
   SELECT set_config('app.current_org_id', $1::text, true);
   ```
   Using `is_local = true` guarantees the tenant setting automatically resets when the transaction ends — safe under PgBouncer / pooled connections!
2. Tenant-scoped tables enforce:
   ```sql
   ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
   ALTER TABLE projects FORCE ROW LEVEL SECURITY;
   CREATE POLICY projects_tenant_isolation ON projects
     USING (organization_id = current_setting('app.current_org_id', true)::uuid)
     WITH CHECK (organization_id = current_setting('app.current_org_id', true)::uuid);
   ```
3. Application queries **also** always pass `where: { organizationId }` explicitly (dual-layer defense).
4. Integration tests run against the non-superuser application DB role so RLS policies are genuinely exercised in CI!

---

## 6. Embedding Dimension Strategy (Gemini + OpenAI)

Because OpenAI (`text-embedding-3-small`, 1536d) and Gemini (`gemini-embedding-001` / `text-embedding-004`, 768d or configured output dimensionality) support configurable dimensions, ProjectPilot AI standardizes on **one configured vector dimension per deployment** (default: **`1536`** if OpenAI or Matryoshka-configured Gemini `outputDimensionality: 1536`, or **`768`** uniformly). The `embedding_model` column prevents accidentally mixing vectors from incompatible embedding models during cosine search, and changing models triggers a documented re-index job.

---

## 7. Normalization Rationale & Excluded Tables

- **No separate `ProjectRole` table in v1:** Roles are a stable, typed 6-role enum mapped in code to granular permissions. Adding a dynamic custom-roles table now would add join complexity without an MVP requirement; if enterprise custom roles are needed later, a migration can promote the enum cleanly.
- **No separate `TaskStatus` lookup table:** Fixed lifecycle guarantees accurate Kanban ordering, burndown charts, and overdue calculations.
- **No `VectorDB` external service:** `pgvector` inside PostgreSQL keeps ACID deletes, joins, and RLS tenant filtering unified in one transaction.
