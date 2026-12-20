export type OrgRole =
  | 'ORG_ADMIN'
  | 'PROJECT_MANAGER'
  | 'TEAM_LEAD'
  | 'DEVELOPER'
  | 'VIEWER_CLIENT';

export const ORG_ROLES: readonly OrgRole[] = [
  'ORG_ADMIN',
  'PROJECT_MANAGER',
  'TEAM_LEAD',
  'DEVELOPER',
  'VIEWER_CLIENT',
] as const;

export const ROLE_LABELS: Readonly<Record<OrgRole, string>> = {
  ORG_ADMIN: 'Organization Admin',
  PROJECT_MANAGER: 'Project Manager',
  TEAM_LEAD: 'Team Lead',
  DEVELOPER: 'Developer',
  VIEWER_CLIENT: 'Viewer / Client',
};

export type MemberStatus = 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
export type ThemePreference = 'LIGHT' | 'DARK' | 'SYSTEM';
export type AIProviderPreference = 'GEMINI' | 'OPENAI';

export type Permission =
  | 'platform:orgs:read'
  | 'platform:audit:read'
  | 'org:settings:update'
  | 'org:members:read'
  | 'org:members:invite'
  | 'org:members:role:update'
  | 'org:members:remove'
  | 'org:audit:read'
  | 'team:create'
  | 'team:update'
  | 'team:delete'
  | 'team:members:manage'
  | 'project:create'
  | 'project:read'
  | 'project:update'
  | 'project:status:transition'
  | 'project:archive'
  | 'project:restore'
  | 'project:members:manage'
  | 'milestone:manage'
  | 'deliverable:manage'
  | 'deliverable:approve'
  | 'document:read'
  | 'document:upload'
  | 'document:delete'
  | 'task:read'
  | 'task:create'
  | 'task:update'
  | 'task:assign'
  | 'task:priority:update'
  | 'task:delete'
  | 'dependency:manage'
  | 'comment:create'
  | 'comment:delete:any'
  | 'discussion:manage'
  | 'meeting_note:manage'
  | 'epic:manage'
  | 'story:manage'
  | 'sprint:manage'
  | 'sprint:start'
  | 'sprint:complete'
  | 'timeline:reschedule'
  | 'workload:read'
  | 'time_entry:create'
  | 'time_entry:read:all'
  | 'budget:read'
  | 'budget:manage'
  | 'cost_rate:read'
  | 'cost_rate:manage'
  | 'report:read'
  | 'report:export'
  | 'ai:assistant:query'
  | 'ai:plan:generate'
  | 'ai:plan:approve'
  | 'ai:tasks:generate'
  | 'ai:risk:analyze'
  | 'ai:action:approve'
  | 'ai:logs:read'
  | 'ai:config:manage';

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectHealth = 'ON_TRACK' | 'AT_RISK' | 'CRITICAL';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskType = 'TASK' | 'BUG' | 'FEATURE' | 'CHORE';
export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'BLOCKED' | 'CANCELLED';
export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';
export type MilestoneStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'MISSED';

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
