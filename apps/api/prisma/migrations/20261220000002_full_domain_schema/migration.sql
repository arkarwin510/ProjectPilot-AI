-- Full Domain Schema Migration: Projects, Teams, Milestones, Deliverables, Budgets,
-- Epics, User Stories, Tasks, Dependencies, Sprints, Time Tracking, Collaboration,
-- Notifications, Activity Logs, Documents/RAG, and AI Tables + RLS Policies.

CREATE TYPE "ProjectStatus" AS ENUM ('PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED');
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "TaskType" AS ENUM ('TASK', 'BUG', 'FEATURE', 'CHORE');
CREATE TYPE "TaskStatus" AS ENUM ('BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED', 'CANCELLED');
CREATE TYPE "DependencyType" AS ENUM ('BLOCKS', 'RELATES_TO', 'DUPLICATES');
CREATE TYPE "SprintStatus" AS ENUM ('PLANNED', 'ACTIVE', 'COMPLETED');
CREATE TYPE "SprintTaskOutcome" AS ENUM ('COMMITTED', 'ADDED_MID_SPRINT', 'COMPLETED', 'CARRIED_OVER', 'REMOVED');
CREATE TYPE "MilestoneStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'MISSED');
CREATE TYPE "DeliverableStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED');
CREATE TYPE "ActionItemStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'DONE', 'PROMOTED');
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED');
CREATE TYPE "AIPlanDraftStatus" AS ENUM ('DRAFT', 'APPROVED', 'REJECTED', 'SUPERSEDED');
CREATE TYPE "AIMessageRole" AS ENUM ('USER', 'ASSISTANT', 'TOOL');
CREATE TYPE "AIToolStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'EXECUTED', 'REJECTED', 'FAILED');

CREATE TABLE "teams" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "lead_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "teams_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teams_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "teams_lead_user_id_fkey" FOREIGN KEY ("lead_user_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "teams_organization_id_name_key" ON "teams"("organization_id", "name");
CREATE INDEX "teams_organization_id_idx" ON "teams"("organization_id");

CREATE TABLE "team_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "team_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "team_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE,
  CONSTRAINT "team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "team_members_team_id_user_id_key" ON "team_members"("team_id", "user_id");
CREATE INDEX "team_members_organization_id_user_id_idx" ON "team_members"("organization_id", "user_id");

CREATE TABLE "projects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "key" VARCHAR(12) NOT NULL,
  "name" VARCHAR(140) NOT NULL,
  "description" TEXT,
  "objectives" TEXT,
  "scope_summary" TEXT,
  "status" "ProjectStatus" NOT NULL DEFAULT 'PLANNING',
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
  "start_date" DATE,
  "end_date" DATE,
  "manager_id" UUID NOT NULL,
  "estimated_effort_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "task_seq_counter" INTEGER NOT NULL DEFAULT 0,
  "story_seq_counter" INTEGER NOT NULL DEFAULT 0,
  "archived_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "projects_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "projects_dates_check" CHECK ("end_date" IS NULL OR "start_date" IS NULL OR "end_date" >= "start_date"),
  CONSTRAINT "projects_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT,
  CONSTRAINT "projects_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "projects_id_organization_id_key" ON "projects"("id", "organization_id");
CREATE UNIQUE INDEX "projects_organization_id_key_key" ON "projects"("organization_id", "key");
CREATE INDEX "projects_organization_id_status_priority_idx" ON "projects"("organization_id", "status", "priority");

CREATE TABLE "project_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "OrgRole" NOT NULL,
  "allocation_percent" INTEGER NOT NULL DEFAULT 100 CHECK ("allocation_percent" >= 0 AND "allocation_percent" <= 100),
  "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_members_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "project_members_project_id_user_id_key" ON "project_members"("project_id", "user_id");
CREATE INDEX "project_members_organization_id_user_id_idx" ON "project_members"("organization_id", "user_id");

CREATE TABLE "project_teams" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "team_id" UUID NOT NULL,
  CONSTRAINT "project_teams_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_teams_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "project_teams_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "project_teams_project_id_team_id_key" ON "project_teams"("project_id", "team_id");
CREATE INDEX "project_teams_organization_id_team_id_idx" ON "project_teams"("organization_id", "team_id");

CREATE TABLE "milestones" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "owner_id" UUID,
  "due_date" DATE NOT NULL,
  "completed_at" TIMESTAMPTZ(6),
  "status" "MilestoneStatus" NOT NULL DEFAULT 'PLANNED',
  "position" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "milestones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "milestones_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "milestones_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE INDEX "milestones_org_project_due_idx" ON "milestones"("organization_id", "project_id", "due_date");
CREATE INDEX "milestones_project_status_idx" ON "milestones"("project_id", "status");

CREATE TABLE "deliverables" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "milestone_id" UUID,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "acceptance_criteria" TEXT,
  "status" "DeliverableStatus" NOT NULL DEFAULT 'DRAFT',
  "due_date" DATE,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "deliverables_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "deliverables_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "deliverables_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE SET NULL
);
CREATE INDEX "deliverables_org_proj_ms_idx" ON "deliverables"("organization_id", "project_id", "milestone_id");

CREATE TABLE "project_budgets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "total_budget" DECIMAL(14,2) NOT NULL CHECK ("total_budget" >= 0),
  "currency" CHAR(3) NOT NULL DEFAULT 'USD',
  "contingency_percent" DECIMAL(5,2) NOT NULL DEFAULT 10,
  "warning_threshold_percent" INTEGER NOT NULL DEFAULT 80,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_budgets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_budgets_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "project_budgets_project_id_key" ON "project_budgets"("project_id");
CREATE INDEX "project_budgets_organization_id_idx" ON "project_budgets"("organization_id");

CREATE TABLE "budget_line_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "budget_id" UUID NOT NULL,
  "category" VARCHAR(60) NOT NULL,
  "label" VARCHAR(160) NOT NULL,
  "estimated_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "actual_non_labor_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "budget_line_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "budget_line_items_budget_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "project_budgets"("id") ON DELETE CASCADE
);
CREATE INDEX "budget_line_items_budget_cat_idx" ON "budget_line_items"("budget_id", "category");

CREATE TABLE "epics" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" TEXT,
  "color" VARCHAR(16) NOT NULL DEFAULT '#2563EB',
  "status" VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  "owner_id" UUID,
  "start_date" DATE,
  "target_date" DATE,
  "position" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "epics_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "epics_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "epics_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE INDEX "epics_org_proj_status_idx" ON "epics"("organization_id", "project_id", "status");

CREATE TABLE "user_stories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "epic_id" UUID,
  "story_key" VARCHAR(24) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "narrative" TEXT,
  "acceptance_criteria" TEXT,
  "story_points" INTEGER,
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
  "status" VARCHAR(32) NOT NULL DEFAULT 'BACKLOG',
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_stories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_stories_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "user_stories_epic_id_fkey" FOREIGN KEY ("epic_id") REFERENCES "epics"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "user_stories_project_id_story_key_key" ON "user_stories"("project_id", "story_key");
CREATE INDEX "user_stories_org_proj_epic_idx" ON "user_stories"("organization_id", "project_id", "epic_id");

CREATE TABLE "tasks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "user_story_id" UUID,
  "milestone_id" UUID,
  "parent_task_id" UUID,
  "task_key" VARCHAR(24) NOT NULL,
  "title" VARCHAR(220) NOT NULL,
  "description" TEXT,
  "acceptance_criteria" TEXT,
  "type" "TaskType" NOT NULL DEFAULT 'TASK',
  "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
  "start_date" DATE,
  "due_date" DATE,
  "completed_at" TIMESTAMPTZ(6),
  "estimated_hours" DECIMAL(8,2) NOT NULL DEFAULT 0,
  "actual_hours" DECIMAL(8,2) NOT NULL DEFAULT 0,
  "story_points" INTEGER,
  "position" INTEGER NOT NULL DEFAULT 0,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_by_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tasks_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "tasks_user_story_id_fkey" FOREIGN KEY ("user_story_id") REFERENCES "user_stories"("id") ON DELETE SET NULL,
  CONSTRAINT "tasks_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE SET NULL,
  CONSTRAINT "tasks_parent_task_id_fkey" FOREIGN KEY ("parent_task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "tasks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "tasks_project_id_task_key_key" ON "tasks"("project_id", "task_key");
CREATE INDEX "tasks_org_proj_status_pos_idx" ON "tasks"("organization_id", "project_id", "status", "position");
CREATE INDEX "tasks_org_due_status_idx" ON "tasks"("organization_id", "due_date", "status");
CREATE INDEX "tasks_parent_task_id_idx" ON "tasks"("parent_task_id");
CREATE INDEX "tasks_milestone_id_idx" ON "tasks"("milestone_id");
CREATE INDEX "tasks_fts_idx" ON "tasks" USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", '')));

CREATE TABLE "task_assignees" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "task_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "assigned_by_id" UUID NOT NULL,
  "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_assignees_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_assignees_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "task_assignees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "task_assignees_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "task_assignees_task_id_user_id_key" ON "task_assignees"("task_id", "user_id");
CREATE INDEX "task_assignees_org_user_idx" ON "task_assignees"("organization_id", "user_id");

CREATE TABLE "labels" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "color_hex" VARCHAR(16) NOT NULL DEFAULT '#64748B',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "labels_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "labels_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "labels_organization_id_name_key" ON "labels"("organization_id", "name");

CREATE TABLE "task_labels" (
  "task_id" UUID NOT NULL,
  "label_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  CONSTRAINT "task_labels_pkey" PRIMARY KEY ("task_id", "label_id"),
  CONSTRAINT "task_labels_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "task_labels_label_id_fkey" FOREIGN KEY ("label_id") REFERENCES "labels"("id") ON DELETE CASCADE
);
CREATE INDEX "task_labels_org_label_idx" ON "task_labels"("organization_id", "label_id");

CREATE TABLE "task_dependencies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "source_task_id" UUID NOT NULL,
  "target_task_id" UUID NOT NULL,
  "type" "DependencyType" NOT NULL DEFAULT 'BLOCKS',
  "lag_days" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "task_dependencies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_dependencies_no_self" CHECK ("source_task_id" <> "target_task_id"),
  CONSTRAINT "task_dependencies_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "task_dependencies_source_task_id_fkey" FOREIGN KEY ("source_task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "task_dependencies_target_task_id_fkey" FOREIGN KEY ("target_task_id") REFERENCES "tasks"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "task_dependencies_unique_edge" ON "task_dependencies"("source_task_id", "target_task_id", "type");
CREATE INDEX "task_dependencies_proj_target_idx" ON "task_dependencies"("project_id", "target_task_id");

CREATE TABLE "sprints" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "goal" TEXT,
  "start_date" DATE,
  "end_date" DATE,
  "status" "SprintStatus" NOT NULL DEFAULT 'PLANNED',
  "committed_points" INTEGER NOT NULL DEFAULT 0,
  "completed_points" INTEGER NOT NULL DEFAULT 0,
  "retro_went_well" TEXT,
  "retro_to_improve" TEXT,
  "retro_action_items" TEXT,
  "started_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sprints_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sprints_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "sprints_single_active_per_project_idx" ON "sprints"("project_id") WHERE "status" = 'ACTIVE';
CREATE INDEX "sprints_org_proj_status_idx" ON "sprints"("organization_id", "project_id", "status");

CREATE TABLE "sprint_tasks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "sprint_id" UUID NOT NULL,
  "task_id" UUID NOT NULL,
  "outcome" "SprintTaskOutcome" NOT NULL DEFAULT 'COMMITTED',
  "points_snapshot" INTEGER NOT NULL DEFAULT 0,
  "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ(6),
  CONSTRAINT "sprint_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sprint_tasks_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE CASCADE,
  CONSTRAINT "sprint_tasks_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "sprint_tasks_sprint_id_task_id_key" ON "sprint_tasks"("sprint_id", "task_id");
CREATE INDEX "sprint_tasks_task_id_idx" ON "sprint_tasks"("task_id");
CREATE INDEX "sprint_tasks_sprint_outcome_idx" ON "sprint_tasks"("sprint_id", "outcome");

CREATE TABLE "sprint_snapshots" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "sprint_id" UUID NOT NULL,
  "snapshot_date" DATE NOT NULL,
  "remaining_points" INTEGER NOT NULL,
  "completed_points" INTEGER NOT NULL,
  "remaining_hours" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "scope_total_points" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sprint_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sprint_snapshots_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "sprint_snapshots_sprint_date_key" ON "sprint_snapshots"("sprint_id", "snapshot_date");

CREATE TABLE "time_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "task_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "work_date" DATE NOT NULL,
  "hours" DECIMAL(6,2) NOT NULL CHECK ("hours" > 0 AND "hours" <= 24),
  "is_billable" BOOLEAN NOT NULL DEFAULT true,
  "hourly_rate_snapshot" DECIMAL(12,2),
  "note" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "time_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "time_entries_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "time_entries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "time_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "time_entries_org_proj_date_idx" ON "time_entries"("organization_id", "project_id", "work_date");
CREATE INDEX "time_entries_task_id_idx" ON "time_entries"("task_id");
CREATE INDEX "time_entries_user_date_idx" ON "time_entries"("user_id", "work_date");

CREATE TABLE "task_comments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "task_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "parent_comment_id" UUID,
  "body_md" TEXT NOT NULL,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "edited_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_comments_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "task_comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "task_comments_parent_id_fkey" FOREIGN KEY ("parent_comment_id") REFERENCES "task_comments"("id") ON DELETE CASCADE
);
CREATE INDEX "task_comments_task_created_idx" ON "task_comments"("task_id", "created_at");
CREATE INDEX "task_comments_org_proj_idx" ON "task_comments"("organization_id", "project_id");

CREATE TABLE "discussions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "body_md" TEXT NOT NULL,
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "discussions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discussions_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "discussions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "discussions_org_proj_pin_idx" ON "discussions"("organization_id", "project_id", "is_pinned", "created_at");

CREATE TABLE "discussion_posts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "discussion_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "body_md" TEXT NOT NULL,
  "edited_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMPTZ(6),
  CONSTRAINT "discussion_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "discussion_posts_discussion_id_fkey" FOREIGN KEY ("discussion_id") REFERENCES "discussions"("id") ON DELETE CASCADE,
  CONSTRAINT "discussion_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "discussion_posts_disc_created_idx" ON "discussion_posts"("discussion_id", "created_at");

CREATE TABLE "meeting_notes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "meeting_date" DATE NOT NULL,
  "attendee_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "notes_md" TEXT NOT NULL,
  "created_by_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "meeting_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "meeting_notes_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "meeting_notes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "meeting_notes_org_proj_date_idx" ON "meeting_notes"("organization_id", "project_id", "meeting_date");

CREATE TABLE "decisions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "meeting_note_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "rationale" TEXT,
  "decided_by_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "decisions_meeting_note_id_fkey" FOREIGN KEY ("meeting_note_id") REFERENCES "meeting_notes"("id") ON DELETE CASCADE,
  CONSTRAINT "decisions_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE INDEX "decisions_meeting_note_id_idx" ON "decisions"("meeting_note_id");

CREATE TABLE "action_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "meeting_note_id" UUID NOT NULL,
  "description" TEXT NOT NULL,
  "owner_id" UUID,
  "due_date" DATE,
  "status" "ActionItemStatus" NOT NULL DEFAULT 'OPEN',
  "promoted_task_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "action_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "action_items_meeting_note_id_fkey" FOREIGN KEY ("meeting_note_id") REFERENCES "meeting_notes"("id") ON DELETE CASCADE,
  CONSTRAINT "action_items_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL,
  CONSTRAINT "action_items_promoted_task_id_fkey" FOREIGN KEY ("promoted_task_id") REFERENCES "tasks"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "action_items_promoted_task_id_key" ON "action_items"("promoted_task_id");
CREATE INDEX "action_items_meeting_note_id_idx" ON "action_items"("meeting_note_id");

CREATE TABLE "attachments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "task_id" UUID,
  "uploaded_by_id" UUID NOT NULL,
  "original_filename" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(500) NOT NULL,
  "mime_type" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256_checksum" VARCHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attachments_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "attachments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE,
  CONSTRAINT "attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "attachments_storage_key_key" ON "attachments"("storage_key");
CREATE INDEX "attachments_org_proj_task_idx" ON "attachments"("organization_id", "project_id", "task_id");

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "type" VARCHAR(60) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "body" TEXT NOT NULL,
  "entity_type" VARCHAR(60),
  "entity_id" VARCHAR(120),
  "read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "notifications_user_org_read_idx" ON "notifications"("user_id", "organization_id", "read_at", "created_at" DESC);

CREATE TABLE "activity_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID,
  "actor_id" UUID,
  "entity_type" VARCHAR(60) NOT NULL,
  "entity_id" VARCHAR(120) NOT NULL,
  "action" VARCHAR(100) NOT NULL,
  "metadata_json" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "activity_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "activity_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE,
  CONSTRAINT "activity_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE INDEX "activity_logs_org_proj_created_idx" ON "activity_logs"("organization_id", "project_id", "created_at" DESC);
CREATE INDEX "activity_logs_entity_idx" ON "activity_logs"("entity_type", "entity_id");

CREATE TABLE "project_documents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "uploaded_by_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "original_filename" VARCHAR(255) NOT NULL,
  "storage_key" VARCHAR(500) NOT NULL,
  "mime_type" VARCHAR(120) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "sha256_checksum" VARCHAR(64) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADED',
  "chunk_count" INTEGER NOT NULL DEFAULT 0,
  "embedding_provider" VARCHAR(32),
  "embedding_model" VARCHAR(80),
  "error_message" TEXT,
  "indexed_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "project_documents_project_org_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE,
  CONSTRAINT "project_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "project_documents_storage_key_key" ON "project_documents"("storage_key");
CREATE INDEX "project_documents_org_proj_status_idx" ON "project_documents"("organization_id", "project_id", "status");

CREATE TABLE "document_embeddings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID NOT NULL,
  "document_id" UUID NOT NULL,
  "chunk_index" INTEGER NOT NULL,
  "content_text" TEXT NOT NULL,
  "section_title" VARCHAR(200),
  "token_count" INTEGER NOT NULL DEFAULT 0,
  "embedding_model" VARCHAR(80),
  "embedding_json" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "document_embeddings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "document_embeddings_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "project_documents"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "document_embeddings_doc_chunk_key" ON "document_embeddings"("document_id", "chunk_index");
CREATE INDEX "document_embeddings_org_proj_doc_idx" ON "document_embeddings"("organization_id", "project_id", "document_id");
CREATE INDEX "document_embeddings_fts_idx" ON "document_embeddings" USING GIN (to_tsvector('english', "content_text"));

-- Add pgvector native column & HNSW index when vector extension is installed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    ALTER TABLE "document_embeddings" ADD COLUMN IF NOT EXISTS "embedding" vector(1536);
    CREATE INDEX IF NOT EXISTS "document_embeddings_vec_hnsw_idx"
      ON "document_embeddings" USING hnsw ("embedding" vector_cosine_ops);
  END IF;
END
$$;

CREATE TABLE "ai_plan_drafts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "created_project_id" UUID,
  "created_by_id" UUID NOT NULL,
  "approved_by_id" UUID,
  "title" VARCHAR(200) NOT NULL,
  "input_brief_json" JSONB NOT NULL,
  "generated_plan_json" JSONB NOT NULL,
  "edited_plan_json" JSONB,
  "status" "AIPlanDraftStatus" NOT NULL DEFAULT 'DRAFT',
  "provider" VARCHAR(32) NOT NULL,
  "model" VARCHAR(80) NOT NULL,
  "prompt_version" VARCHAR(32) NOT NULL,
  "idempotency_key" VARCHAR(120),
  "approved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_plan_drafts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_plan_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "ai_plan_drafts_created_project_id_fkey" FOREIGN KEY ("created_project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  CONSTRAINT "ai_plan_drafts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "ai_plan_drafts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "ai_plan_drafts_org_idem_key" ON "ai_plan_drafts"("organization_id", "idempotency_key");
CREATE INDEX "ai_plan_drafts_org_status_idx" ON "ai_plan_drafts"("organization_id", "status", "created_at" DESC);

CREATE TABLE "ai_conversations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID,
  "user_id" UUID NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "last_message_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_conversations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "ai_conversations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  CONSTRAINT "ai_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "ai_conversations_org_user_idx" ON "ai_conversations"("organization_id", "user_id", "last_message_at" DESC);
CREATE INDEX "ai_conversations_project_id_idx" ON "ai_conversations"("project_id");

CREATE TABLE "ai_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "conversation_id" UUID NOT NULL,
  "role" "AIMessageRole" NOT NULL,
  "content_text" TEXT NOT NULL,
  "structured_json" JSONB,
  "citations_json" JSONB,
  "provider" VARCHAR(32),
  "model" VARCHAR(80),
  "prompt_version" VARCHAR(32),
  "input_tokens" INTEGER NOT NULL DEFAULT 0,
  "output_tokens" INTEGER NOT NULL DEFAULT 0,
  "estimated_cost_usd" DECIMAL(12,6) NOT NULL DEFAULT 0,
  "latency_ms" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE
);
CREATE INDEX "ai_messages_conv_created_idx" ON "ai_messages"("conversation_id", "created_at");

CREATE TABLE "ai_tool_executions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "project_id" UUID,
  "conversation_id" UUID,
  "message_id" UUID,
  "requested_by_id" UUID NOT NULL,
  "approved_by_id" UUID,
  "tool_name" VARCHAR(80) NOT NULL,
  "requires_approval" BOOLEAN NOT NULL DEFAULT false,
  "status" "AIToolStatus" NOT NULL,
  "validated_input_json" JSONB NOT NULL,
  "result_summary_json" JSONB,
  "error_code" VARCHAR(60),
  "error_message" TEXT,
  "idempotency_key" VARCHAR(120) NOT NULL,
  "executed_at" TIMESTAMPTZ(6),
  "expires_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_tool_executions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_tool_executions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE,
  CONSTRAINT "ai_tool_executions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL,
  CONSTRAINT "ai_tool_executions_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE SET NULL,
  CONSTRAINT "ai_tool_executions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "ai_messages"("id") ON DELETE SET NULL,
  CONSTRAINT "ai_tool_executions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT,
  CONSTRAINT "ai_tool_executions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL
);
CREATE UNIQUE INDEX "ai_tool_executions_org_idem_key" ON "ai_tool_executions"("organization_id", "idempotency_key");
CREATE INDEX "ai_tool_executions_org_status_idx" ON "ai_tool_executions"("organization_id", "status", "created_at" DESC);
CREATE INDEX "ai_tool_executions_proj_tool_idx" ON "ai_tool_executions"("project_id", "tool_name");

-- Enable FORCE ROW LEVEL SECURITY across all new tenant-scoped tables
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'teams','team_members','projects','project_members','project_teams',
    'milestones','deliverables','project_budgets','budget_line_items',
    'epics','user_stories','tasks','task_assignees','labels','task_labels',
    'task_dependencies','sprints','sprint_tasks','sprint_snapshots',
    'time_entries','task_comments','discussions','discussion_posts',
    'meeting_notes','decisions','action_items','attachments','notifications',
    'activity_logs','project_documents','document_embeddings',
    'ai_plan_drafts','ai_conversations','ai_messages','ai_tool_executions'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (current_setting(''app.bypass_rls'', true) = ''on'' OR organization_id = NULLIF(current_setting(''app.current_org_id'', true), '''')::uuid) WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on'' OR organization_id = NULLIF(current_setting(''app.current_org_id'', true), '''')::uuid)',
      tbl || '_tenant_isolation',
      tbl
    );
  END LOOP;
END
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'projectpilot_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO projectpilot_app;
    REVOKE UPDATE, DELETE ON "audit_logs" FROM projectpilot_app;
  END IF;
END
$$;
