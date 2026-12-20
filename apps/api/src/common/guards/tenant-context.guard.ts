import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MemberStatus, OrgRole, resolveRolePermissions } from '@projectpilot/shared-types';
import { PrismaService } from '../../database/prisma.service';
import {
  IS_PUBLIC_KEY,
  REQUIRE_SUPER_ADMIN_KEY,
  SKIP_ORG_SCOPE_KEY,
} from '../decorators/auth.decorators';
import { RequestWithContext } from '../types/request-context';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipOrg = this.reflector.getAllAndOverride<boolean>(SKIP_ORG_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isSuperAdminRoute = this.reflector.getAllAndOverride<boolean>(REQUIRE_SUPER_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic || skipOrg || isSuperAdminRoute) return true;

    const req = context.switchToHttp().getRequest<RequestWithContext>();
    if (!req.user) return false;

    const rawOrgId = req.headers['x-organization-id'];
    if (typeof rawOrgId !== 'string' || !UUID_REGEX.test(rawOrgId.trim())) {
      throw new BadRequestException('A valid X-Organization-Id header is required.');
    }
    const organizationId = rawOrgId.trim();

    const userId = req.user.id;
    const membership = await this.prisma.runInContext(
      { organizationId, userId },
      async (tx) =>
        tx.organizationMember.findFirst({
          where: {
            organizationId,
            userId,
            status: MemberStatus.ACTIVE,
            organization: { deletedAt: null },
          },
          select: { id: true, organizationId: true, role: true },
        }),
    );

    // Return 404 rather than 403 to prevent cross-tenant organization ID enumeration
    if (!membership) {
      throw new NotFoundException('Organization not found or access denied.');
    }

    const role = membership.role as OrgRole;
    req.orgContext = {
      organizationId: membership.organizationId,
      membershipId: membership.id,
      role,
      permissions: resolveRolePermissions(role),
    };

    return true;
  }
}
