import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Permission } from '@projectpilot/shared-types';
import {
  ActiveOrgContext,
  AuthenticatedUser,
  RequestWithContext,
} from '../types/request-context';

export const IS_PUBLIC_KEY = 'isPublic';
export const SKIP_ORG_SCOPE_KEY = 'skipOrgScope';
export const REQUIRE_SUPER_ADMIN_KEY = 'requireSuperAdmin';
export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const SkipOrgScope = () => SetMetadata(SKIP_ORG_SCOPE_KEY, true);
export const RequireSuperAdmin = () => SetMetadata(REQUIRE_SUPER_ADMIN_KEY, true);
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest<RequestWithContext>();
    if (!req.user) {
      throw new Error('CurrentUser decorator used on unauthenticated route');
    }
    return req.user;
  },
);

export const CurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ActiveOrgContext => {
    const req = ctx.switchToHttp().getRequest<RequestWithContext>();
    if (!req.orgContext) {
      throw new Error('CurrentOrg decorator used without TenantContextGuard');
    }
    return req.orgContext;
  },
);

export const CorrelationId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest<RequestWithContext>();
    return req.correlationId ?? 'unknown';
  },
);
