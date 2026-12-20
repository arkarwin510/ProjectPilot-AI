import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  hasPermission,
  OrgRole,
  Permission,
  resolveRolePermissions,
} from '@projectpilot/shared-types';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { TenantContextGuard } from '../src/common/guards/tenant-context.guard';

function makeContext(req: Record<string, any>) {
  return {
    getHandler: () => () => undefined,
    getClass: () => class Dummy {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as any;
}

describe('RBAC & Multi-Tenant Guards (unit)', () => {
  it('grants ORG_ADMIN governance permissions and denies them to non-admins', () => {
    expect(hasPermission(OrgRole.ORG_ADMIN, Permission.ORG_SETTINGS_UPDATE)).toBe(true);
    expect(hasPermission(OrgRole.ORG_ADMIN, Permission.ORG_MEMBERS_INVITE)).toBe(true);
    expect(hasPermission(OrgRole.ORG_ADMIN, Permission.ORG_AUDIT_READ)).toBe(true);

    for (const role of [
      OrgRole.PROJECT_MANAGER,
      OrgRole.TEAM_LEAD,
      OrgRole.DEVELOPER,
      OrgRole.VIEWER_CLIENT,
    ]) {
      expect(hasPermission(role, Permission.ORG_SETTINGS_UPDATE)).toBe(false);
      expect(hasPermission(role, Permission.ORG_MEMBERS_INVITE)).toBe(false);
      expect(hasPermission(role, Permission.ORG_AUDIT_READ)).toBe(false);
    }
  });

  it('restricts VIEWER_CLIENT to read/export permissions only', () => {
    expect(hasPermission(OrgRole.VIEWER_CLIENT, Permission.TASK_CREATE)).toBe(false);
    expect(hasPermission(OrgRole.VIEWER_CLIENT, Permission.TASK_UPDATE)).toBe(false);
    expect(hasPermission(OrgRole.VIEWER_CLIENT, Permission.BUDGET_READ)).toBe(false);
    expect(hasPermission(OrgRole.VIEWER_CLIENT, Permission.AI_ASSISTANT_QUERY)).toBe(false);
    expect(hasPermission(OrgRole.VIEWER_CLIENT, Permission.PROJECT_READ)).toBe(true);
  });

  it('PermissionsGuard enforces required permissions and Super Admin flag', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => {
        if (key === 'requiredPermissions') return [Permission.ORG_MEMBERS_INVITE];
        return false;
      }),
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);

    expect(() =>
      guard.canActivate(
        makeContext({
          user: { id: 'u1', isSuperAdmin: false },
          orgContext: { permissions: resolveRolePermissions(OrgRole.DEVELOPER) },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        makeContext({
          user: { id: 'u1', isSuperAdmin: false },
          orgContext: { permissions: resolveRolePermissions(OrgRole.ORG_ADMIN) },
        }),
      ),
    ).toBe(true);

    const superReflector = {
      getAllAndOverride: jest.fn((key: string) => key === 'requireSuperAdmin'),
    } as unknown as Reflector;
    const superGuard = new PermissionsGuard(superReflector);
    expect(() =>
      superGuard.canActivate(makeContext({ user: { id: 'u1', isSuperAdmin: false } })),
    ).toThrow(ForbiddenException);
    expect(
      superGuard.canActivate(makeContext({ user: { id: 'u1', isSuperAdmin: true } })),
    ).toBe(true);
  });

  it('TenantContextGuard rejects missing UUID and returns 404 for cross-org access', async () => {
    const reflector = { getAllAndOverride: jest.fn(() => false) } as unknown as Reflector;
    const prisma: any = {
      runInContext: jest.fn(async (_ctx: any, fn: any) =>
        fn({
          organizationMember: {
            findFirst: jest.fn(async () => null),
          },
        }),
      ),
    };

    const guard = new TenantContextGuard(reflector, prisma);

    await expect(
      guard.canActivate(makeContext({ user: { id: 'u1' }, headers: {} })),
    ).rejects.toThrow(BadRequestException);

    await expect(
      guard.canActivate(
        makeContext({
          user: { id: 'u1' },
          headers: { 'x-organization-id': '11111111-1111-1111-1111-111111111111' },
        }),
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
