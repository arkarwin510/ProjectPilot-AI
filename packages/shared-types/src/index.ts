export enum OrgRole {
  ORG_ADMIN = 'ORG_ADMIN',
  PROJECT_MANAGER = 'PROJECT_MANAGER',
  TEAM_LEAD = 'TEAM_LEAD',
  DEVELOPER = 'DEVELOPER',
  VIEWER_CLIENT = 'VIEWER_CLIENT',
}

export const ORG_ROLES: readonly OrgRole[] = [
  OrgRole.ORG_ADMIN,
  OrgRole.PROJECT_MANAGER,
  OrgRole.TEAM_LEAD,
  OrgRole.DEVELOPER,
  OrgRole.VIEWER_CLIENT,
] as const;

export const ROLE_LABELS: Readonly<Record<OrgRole, string>> = {
  [OrgRole.ORG_ADMIN]: 'Organization Admin',
  [OrgRole.PROJECT_MANAGER]: 'Project Manager',
  [OrgRole.TEAM_LEAD]: 'Team Lead',
  [OrgRole.DEVELOPER]: 'Developer',
  [OrgRole.VIEWER_CLIENT]: 'Viewer / Client',
};

export const ROLE_DESCRIPTIONS: Readonly<Record<OrgRole, string>> = {
  [OrgRole.ORG_ADMIN]:
    'Full access to organization settings, members, billing, teams, and projects.',
  [OrgRole.PROJECT_MANAGER]:
    'Plans and delivers projects, sprints, milestones, budgets, and reports.',
  [OrgRole.TEAM_LEAD]: 'Manages sprint backlogs, assigns tasks, and resolves technical blockers.',
  [OrgRole.DEVELOPER]:
    'Executes assigned tasks, updates task status, logs effort, and collaborates.',
  [OrgRole.VIEWER_CLIENT]: 'Read-only access to approved project status, milestones, and reports.',
};

export enum MemberStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REMOVED = 'REMOVED',
}

export enum InvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
}

export enum ThemePreference {
  LIGHT = 'LIGHT',
  DARK = 'DARK',
  SYSTEM = 'SYSTEM',
}

export enum AIProviderPreference {
  GEMINI = 'GEMINI',
  OPENAI = 'OPENAI',
}

export enum ProjectStatus {
  PLANNING = 'PLANNING',
  ACTIVE = 'ACTIVE',
  ON_HOLD = 'ON_HOLD',
  COMPLETED = 'COMPLETED',
  ARCHIVED = 'ARCHIVED',
}

export enum ProjectHealth {
  ON_TRACK = 'ON_TRACK',
  AT_RISK = 'AT_RISK',
  CRITICAL = 'CRITICAL',
}

export enum Priority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum TaskType {
  TASK = 'TASK',
  BUG = 'BUG',
  FEATURE = 'FEATURE',
  CHORE = 'CHORE',
}

export enum TaskStatus {
  BACKLOG = 'BACKLOG',
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  DONE = 'DONE',
  BLOCKED = 'BLOCKED',
  CANCELLED = 'CANCELLED',
}

export enum DependencyType {
  BLOCKS = 'BLOCKS',
  RELATES_TO = 'RELATES_TO',
  DUPLICATES = 'DUPLICATES',
}

export enum SprintStatus {
  PLANNED = 'PLANNED',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
}

export enum SprintTaskOutcome {
  COMMITTED = 'COMMITTED',
  ADDED_MID_SPRINT = 'ADDED_MID_SPRINT',
  COMPLETED = 'COMPLETED',
  CARRIED_OVER = 'CARRIED_OVER',
  REMOVED = 'REMOVED',
}

export enum MilestoneStatus {
  PLANNED = 'PLANNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  MISSED = 'MISSED',
}

export enum DeliverableStatus {
  DRAFT = 'DRAFT',
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
}

export enum DocumentStatus {
  UPLOADED = 'UPLOADED',
  PROCESSING = 'PROCESSING',
  INDEXED = 'INDEXED',
  FAILED = 'FAILED',
}

export enum AIPlanDraftStatus {
  DRAFT = 'DRAFT',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUPERSEDED = 'SUPERSEDED',
}

export enum AIToolStatus {
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  EXECUTED = 'EXECUTED',
  REJECTED = 'REJECTED',
  FAILED = 'FAILED',
}

export enum Permission {
  // Platform (Super Admin only)
  PLATFORM_ORGS_READ = 'platform:orgs:read',
  PLATFORM_AUDIT_READ = 'platform:audit:read',

  // Organization & Governance
  ORG_SETTINGS_UPDATE = 'org:settings:update',
  ORG_MEMBERS_READ = 'org:members:read',
  ORG_MEMBERS_INVITE = 'org:members:invite',
  ORG_MEMBERS_ROLE_UPDATE = 'org:members:role:update',
  ORG_MEMBERS_REMOVE = 'org:members:remove',
  ORG_AUDIT_READ = 'org:audit:read',

  // Teams
  TEAM_CREATE = 'team:create',
  TEAM_UPDATE = 'team:update',
  TEAM_DELETE = 'team:delete',
  TEAM_MEMBERS_MANAGE = 'team:members:manage',

  // Projects & Milestones
  PROJECT_CREATE = 'project:create',
  PROJECT_READ = 'project:read',
  PROJECT_UPDATE = 'project:update',
  PROJECT_STATUS_TRANSITION = 'project:status:transition',
  PROJECT_ARCHIVE = 'project:archive',
  PROJECT_RESTORE = 'project:restore',
  PROJECT_MEMBERS_MANAGE = 'project:members:manage',
  MILESTONE_MANAGE = 'milestone:manage',
  DELIVERABLE_MANAGE = 'deliverable:manage',
  DELIVERABLE_APPROVE = 'deliverable:approve',
  DOCUMENT_READ = 'document:read',
  DOCUMENT_UPLOAD = 'document:upload',
  DOCUMENT_DELETE = 'document:delete',

  // Tasks, Agile & Collaboration
  TASK_READ = 'task:read',
  TASK_CREATE = 'task:create',
  TASK_UPDATE = 'task:update',
  TASK_ASSIGN = 'task:assign',
  TASK_PRIORITY_UPDATE = 'task:priority:update',
  TASK_DELETE = 'task:delete',
  DEPENDENCY_MANAGE = 'dependency:manage',
  COMMENT_CREATE = 'comment:create',
  COMMENT_DELETE_ANY = 'comment:delete:any',
  DISCUSSION_MANAGE = 'discussion:manage',
  MEETING_NOTE_MANAGE = 'meeting_note:manage',
  EPIC_MANAGE = 'epic:manage',
  STORY_MANAGE = 'story:manage',
  SPRINT_MANAGE = 'sprint:manage',
  SPRINT_START = 'sprint:start',
  SPRINT_COMPLETE = 'sprint:complete',
  TIMELINE_RESCHEDULE = 'timeline:reschedule',
  WORKLOAD_READ = 'workload:read',

  // Reports, Time & Budgets
  TIME_ENTRY_CREATE = 'time_entry:create',
  TIME_ENTRY_READ_ALL = 'time_entry:read:all',
  BUDGET_READ = 'budget:read',
  BUDGET_MANAGE = 'budget:manage',
  COST_RATE_READ = 'cost_rate:read',
  COST_RATE_MANAGE = 'cost_rate:manage',
  REPORT_READ = 'report:read',
  REPORT_EXPORT = 'report:export',

  // AI
  AI_ASSISTANT_QUERY = 'ai:assistant:query',
  AI_PLAN_GENERATE = 'ai:plan:generate',
  AI_PLAN_APPROVE = 'ai:plan:approve',
  AI_TASKS_GENERATE = 'ai:tasks:generate',
  AI_RISK_ANALYZE = 'ai:risk:analyze',
  AI_ACTION_APPROVE = 'ai:action:approve',
  AI_LOGS_READ = 'ai:logs:read',
  AI_CONFIG_MANAGE = 'ai:config:manage',
}

export const SUPER_ADMIN_PERMISSIONS: readonly Permission[] = [
  Permission.PLATFORM_ORGS_READ,
  Permission.PLATFORM_AUDIT_READ,
] as const;

export const ROLE_PERMISSIONS: Readonly<Record<OrgRole, readonly Permission[]>> = {
  [OrgRole.ORG_ADMIN]: Object.values(Permission).filter(
    (p) => p !== Permission.PLATFORM_ORGS_READ && p !== Permission.PLATFORM_AUDIT_READ,
  ),
  [OrgRole.PROJECT_MANAGER]: [
    Permission.ORG_MEMBERS_READ,
    Permission.TEAM_CREATE,
    Permission.TEAM_UPDATE,
    Permission.TEAM_DELETE,
    Permission.TEAM_MEMBERS_MANAGE,
    Permission.PROJECT_CREATE,
    Permission.PROJECT_READ,
    Permission.PROJECT_UPDATE,
    Permission.PROJECT_STATUS_TRANSITION,
    Permission.PROJECT_ARCHIVE,
    Permission.PROJECT_MEMBERS_MANAGE,
    Permission.MILESTONE_MANAGE,
    Permission.DELIVERABLE_MANAGE,
    Permission.DELIVERABLE_APPROVE,
    Permission.DOCUMENT_READ,
    Permission.DOCUMENT_UPLOAD,
    Permission.DOCUMENT_DELETE,
    Permission.TASK_READ,
    Permission.TASK_CREATE,
    Permission.TASK_UPDATE,
    Permission.TASK_ASSIGN,
    Permission.TASK_PRIORITY_UPDATE,
    Permission.TASK_DELETE,
    Permission.DEPENDENCY_MANAGE,
    Permission.COMMENT_CREATE,
    Permission.COMMENT_DELETE_ANY,
    Permission.DISCUSSION_MANAGE,
    Permission.MEETING_NOTE_MANAGE,
    Permission.EPIC_MANAGE,
    Permission.STORY_MANAGE,
    Permission.SPRINT_MANAGE,
    Permission.SPRINT_START,
    Permission.SPRINT_COMPLETE,
    Permission.TIMELINE_RESCHEDULE,
    Permission.WORKLOAD_READ,
    Permission.TIME_ENTRY_CREATE,
    Permission.TIME_ENTRY_READ_ALL,
    Permission.BUDGET_READ,
    Permission.BUDGET_MANAGE,
    Permission.COST_RATE_READ,
    Permission.REPORT_READ,
    Permission.REPORT_EXPORT,
    Permission.AI_ASSISTANT_QUERY,
    Permission.AI_PLAN_GENERATE,
    Permission.AI_PLAN_APPROVE,
    Permission.AI_TASKS_GENERATE,
    Permission.AI_RISK_ANALYZE,
    Permission.AI_ACTION_APPROVE,
    Permission.AI_LOGS_READ,
  ],
  [OrgRole.TEAM_LEAD]: [
    Permission.ORG_MEMBERS_READ,
    Permission.TEAM_MEMBERS_MANAGE,
    Permission.PROJECT_READ,
    Permission.MILESTONE_MANAGE,
    Permission.DELIVERABLE_MANAGE,
    Permission.DOCUMENT_READ,
    Permission.DOCUMENT_UPLOAD,
    Permission.TASK_READ,
    Permission.TASK_CREATE,
    Permission.TASK_UPDATE,
    Permission.TASK_ASSIGN,
    Permission.TASK_PRIORITY_UPDATE,
    Permission.TASK_DELETE,
    Permission.DEPENDENCY_MANAGE,
    Permission.COMMENT_CREATE,
    Permission.DISCUSSION_MANAGE,
    Permission.MEETING_NOTE_MANAGE,
    Permission.EPIC_MANAGE,
    Permission.STORY_MANAGE,
    Permission.SPRINT_MANAGE,
    Permission.TIMELINE_RESCHEDULE,
    Permission.WORKLOAD_READ,
    Permission.TIME_ENTRY_CREATE,
    Permission.TIME_ENTRY_READ_ALL,
    Permission.REPORT_READ,
    Permission.REPORT_EXPORT,
    Permission.AI_ASSISTANT_QUERY,
    Permission.AI_TASKS_GENERATE,
    Permission.AI_RISK_ANALYZE,
    Permission.AI_ACTION_APPROVE,
  ],
  [OrgRole.DEVELOPER]: [
    Permission.ORG_MEMBERS_READ,
    Permission.PROJECT_READ,
    Permission.DOCUMENT_READ,
    Permission.TASK_READ,
    Permission.TASK_CREATE,
    Permission.TASK_UPDATE,
    Permission.COMMENT_CREATE,
    Permission.DISCUSSION_MANAGE,
    Permission.TIME_ENTRY_CREATE,
    Permission.REPORT_READ,
    Permission.AI_ASSISTANT_QUERY,
  ],
  [OrgRole.VIEWER_CLIENT]: [
    Permission.ORG_MEMBERS_READ,
    Permission.PROJECT_READ,
    Permission.DOCUMENT_READ,
    Permission.TASK_READ,
    Permission.COMMENT_CREATE,
    Permission.REPORT_READ,
    Permission.REPORT_EXPORT,
  ],
};

export const PROJECT_STATUS_TRANSITIONS: Readonly<Record<ProjectStatus, readonly ProjectStatus[]>> =
  {
    [ProjectStatus.PLANNING]: [ProjectStatus.ACTIVE, ProjectStatus.ON_HOLD],
    [ProjectStatus.ACTIVE]: [
      ProjectStatus.PLANNING,
      ProjectStatus.ON_HOLD,
      ProjectStatus.COMPLETED,
      ProjectStatus.ARCHIVED,
    ],
    [ProjectStatus.ON_HOLD]: [
      ProjectStatus.ACTIVE,
      ProjectStatus.COMPLETED,
      ProjectStatus.ARCHIVED,
    ],
    [ProjectStatus.COMPLETED]: [ProjectStatus.ARCHIVED, ProjectStatus.ACTIVE],
    [ProjectStatus.ARCHIVED]: [ProjectStatus.ACTIVE],
  };

export function resolveRolePermissions(role: OrgRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  details?: Record<string, unknown>;
  correlationId: string;
  timestamp: string;
  path: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface UserOrganizationMembershipDto {
  organizationId: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  role: OrgRole;
  status: MemberStatus;
  permissions: readonly Permission[];
}

export interface UserProfileDto {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  timezone: string;
  theme: ThemePreference;
  isSuperAdmin: boolean;
  createdAt: string;
  organizations: UserOrganizationMembershipDto[];
}

export interface AuthResponseDto {
  accessToken: string;
  user: UserProfileDto;
}

export interface SessionDto {
  id: string;
  deviceLabel: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface OrganizationDetailDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  defaultCurrency: string;
  defaultTimezone: string;
  weeklyWorkHours: number;
  aiProvider: AIProviderPreference;
  aiMonthlyTokenLimit: number;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  pendingInvitationCount: number;
  currentUserRole: OrgRole;
  currentUserPermissions: readonly Permission[];
}

export interface OrganizationMemberDto {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  role: OrgRole;
  status: MemberStatus;
  weeklyCapacityHours: number;
  joinedAt: string;
}

export interface InvitationDto {
  id: string;
  email: string;
  role: OrgRole;
  status: InvitationStatus;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  invitedBy: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface AuditLogDto {
  id: string;
  organizationId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  ipAddress: string | null;
  correlationId: string | null;
  changesJson: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface AdminOrganizationSummaryDto {
  id: string;
  name: string;
  slug: string;
  memberCount: number;
  defaultCurrency: string;
  aiProvider: AIProviderPreference;
  createdAt: string;
  deletedAt: string | null;
}
