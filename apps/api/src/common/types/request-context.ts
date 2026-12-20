import { Request } from 'express';
import { OrgRole, Permission } from '@projectpilot/shared-types';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  sessionId: string;
}

export interface ActiveOrgContext {
  organizationId: string;
  membershipId: string;
  role: OrgRole;
  permissions: readonly Permission[];
}

export interface RequestWithContext extends Request {
  correlationId?: string;
  user?: AuthenticatedUser;
  orgContext?: ActiveOrgContext;
}
