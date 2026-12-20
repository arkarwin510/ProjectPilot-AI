import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  InvitationStatus,
  MemberStatus,
  OrgRole,
  resolveRolePermissions,
} from '@projectpilot/shared-types';
import { TokenService } from '../src/auth/token.service';
import { InMemoryEmailProvider } from '../src/common/mail/in-memory-email.provider';
import { MembershipsService } from '../src/memberships/memberships.service';
import { OrganizationsService } from '../src/organizations/organizations.service';

describe('OrganizationsService & MembershipsService (unit)', () => {
  const orgs = new Map<string, any>();
  const members = new Map<string, any>();
  const invites = new Map<string, any>();
  const users = new Map<string, any>();

  const mockTx: any = {
    organization: {
      findUnique: jest.fn(async ({ where }: any) => {
        for (const o of orgs.values()) if (o.slug === where.slug) return o;
        return null;
      }),
      findUniqueOrThrow: jest.fn(async ({ where }: any) => orgs.get(where.id)),
      findFirst: jest.fn(async ({ where }: any) => orgs.get(where.id) ?? null),
      create: jest.fn(async ({ data }: any) => {
        const o = {
          id: `org-${orgs.size + 1}`,
          description: null,
          logoUrl: null,
          defaultCurrency: 'USD',
          defaultTimezone: 'UTC',
          weeklyWorkHours: 40,
          aiProvider: 'GEMINI',
          aiMonthlyTokenLimit: 500000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          ...data,
        };
        orgs.set(o.id, o);
        return o;
      }),
    },
    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        for (const u of users.values()) if (u.email === where.email) return u;
        return null;
      }),
    },
    organizationMember: {
      create: jest.fn(async ({ data }: any) => {
        const m = { id: `mem-${members.size + 1}`, joinedAt: new Date(), ...data };
        members.set(m.id, m);
        return m;
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        for (const m of members.values()) {
          const matchId = where.id ? m.id === where.id : true;
          const matchOrg = where.organizationId ? m.organizationId === where.organizationId : true;
          const matchUser = where.userId ? m.userId === where.userId : true;
          const matchStatus = where.status ? m.status === where.status : true;
          if (matchId && matchOrg && matchUser && matchStatus) {
            return {
              ...m,
              user: users.get(m.userId) ?? {
                id: m.userId,
                email: 'a@b.com',
                fullName: 'User',
                avatarUrl: null,
                jobTitle: null,
              },
            };
          }
        }
        return null;
      }),
      count: jest.fn(
        async ({ where }: any) =>
          Array.from(members.values()).filter(
            (m) =>
              m.organizationId === where.organizationId &&
              (!where.role || m.role === where.role) &&
              (!where.status || m.status === where.status),
          ).length,
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const m = members.get(where.id);
        const next = { ...m, ...data };
        members.set(m.id, next);
        return {
          ...next,
          user: users.get(next.userId) ?? {
            id: next.userId,
            email: 'a@b.com',
            fullName: 'User',
            avatarUrl: null,
            jobTitle: null,
          },
        };
      }),
      upsert: jest.fn(async ({ where, create, update }: any) => {
        const existing = Array.from(members.values()).find(
          (m) =>
            m.organizationId === where.organizationId_userId.organizationId &&
            m.userId === where.organizationId_userId.userId,
        );
        if (existing) {
          const next = { ...existing, ...update };
          members.set(existing.id, next);
          return next;
        }
        const m = { id: `mem-${members.size + 1}`, joinedAt: new Date(), ...create };
        members.set(m.id, m);
        return m;
      }),
    },
    organizationInvitation: {
      findFirst: jest.fn(async ({ where }: any) => {
        for (const i of invites.values()) {
          if (
            i.organizationId === where.organizationId &&
            (!where.id || i.id === where.id) &&
            (!where.email || i.email === where.email) &&
            (!where.status || i.status === where.status)
          ) {
            return i;
          }
        }
        return null;
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        for (const i of invites.values()) {
          if (i.tokenHash === where.tokenHash) {
            return { ...i, organization: orgs.get(i.organizationId) };
          }
        }
        return null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const i = {
          id: `inv-${invites.size + 1}`,
          acceptedAt: null,
          createdAt: new Date(),
          ...data,
          invitedBy: { id: data.invitedById, fullName: 'Maya', email: 'maya@acme.com' },
        };
        invites.set(i.id, i);
        return i;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const i = invites.get(where.id);
        const next = { ...i, ...data };
        invites.set(i.id, next);
        return next;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, i] of invites.entries()) {
          if (
            (!where.id || i.id === where.id) &&
            (!where.status || i.status === where.status) &&
            (!where.email || i.email === where.email) &&
            (!where.expiresAt?.lte || i.expiresAt <= where.expiresAt.lte)
          ) {
            invites.set(id, { ...i, ...data });
            count++;
          }
        }
        return { count };
      }),
    },
  };

  const mockPrisma: any = {
    organization: mockTx.organization,
    runInContext: jest.fn(async (_ctx: any, fn: any) => fn(mockTx)),
    runAsSystem: jest.fn(async (_reason: string, fn: any) => fn(mockTx)),
  };
  const mockAudit: any = { record: jest.fn(async () => undefined) };
  const config = new ConfigService({
    JWT_ACCESS_SECRET: 'unit_test_secret_minimum_32_characters_long',
    INVITATION_TTL_DAYS: 7,
    WEB_URL: 'http://localhost:4200',
  });
  const tokenService = new TokenService(new JwtService({}), config);
  const emailProvider = new InMemoryEmailProvider();

  const orgService = new OrganizationsService(mockPrisma, mockAudit);
  const memberService = new MembershipsService(
    mockPrisma,
    tokenService,
    mockAudit,
    config,
    emailProvider,
  );

  beforeEach(() => {
    orgs.clear();
    members.clear();
    invites.clear();
    users.clear();
    emailProvider.clear();
    jest.clearAllMocks();
    users.set('u-maya', {
      id: 'u-maya',
      email: 'maya@acme.com',
      fullName: 'Maya',
      avatarUrl: null,
      jobTitle: 'Admin',
    });
    users.set('u-sam', {
      id: 'u-sam',
      email: 'sam@acme.com',
      fullName: 'Sam',
      avatarUrl: null,
      jobTitle: 'Dev',
    });
  });

  it('creates an organization with creator as ORG_ADMIN and prevents duplicate slugs', async () => {
    const org = await orgService.create('u-maya', { name: 'Acme Studio' }, {});
    expect(org.slug).toBe('acme-studio');
    expect(org.currentUserRole).toBe(OrgRole.ORG_ADMIN);

    await expect(orgService.create('u-maya', { name: 'Acme Studio' }, {})).rejects.toThrow(
      ConflictException,
    );
  });

  it('prevents demoting or removing the last active ORG_ADMIN', async () => {
    const org = await orgService.create('u-maya', { name: 'Solo Org' }, {});
    const adminMembership = Array.from(members.values())[0];
    const orgCtx = {
      organizationId: org.id,
      membershipId: adminMembership.id,
      role: OrgRole.ORG_ADMIN,
      permissions: resolveRolePermissions(OrgRole.ORG_ADMIN),
    };

    await expect(
      memberService.updateMember(
        orgCtx,
        'u-maya',
        adminMembership.id,
        { role: OrgRole.DEVELOPER },
        {},
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      memberService.removeMember(orgCtx, 'u-maya', adminMembership.id, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('invites a member, blocks mismatched email accept, blocks revoked invite, and accepts valid invite', async () => {
    const org = await orgService.create('u-maya', { name: 'Invite Org' }, {});
    const adminMembership = Array.from(members.values())[0];
    const orgCtx = {
      organizationId: org.id,
      membershipId: adminMembership.id,
      role: OrgRole.ORG_ADMIN,
      permissions: resolveRolePermissions(OrgRole.ORG_ADMIN),
    };

    const actor = {
      id: 'u-maya',
      email: 'maya@acme.com',
      fullName: 'Maya',
      isSuperAdmin: false,
      sessionId: 's1',
    };
    await memberService.inviteMember(
      orgCtx,
      actor,
      { email: 'sam@acme.com', role: OrgRole.DEVELOPER },
      {},
    );
    expect(emailProvider.sent).toHaveLength(1);

    const token = decodeURIComponent(emailProvider.sent[0]!.text.match(/token=([^\s]+)/)![1]!);

    // Wrong email cannot accept
    await expect(memberService.acceptInvitation(actor, token, {})).rejects.toThrow(
      ForbiddenException,
    );

    // Correct email accepts
    const samUser = {
      id: 'u-sam',
      email: 'sam@acme.com',
      fullName: 'Sam',
      isSuperAdmin: false,
      sessionId: 's2',
    };
    const joined = await memberService.acceptInvitation(samUser, token, {});
    expect(joined.role).toBe(OrgRole.DEVELOPER);
    expect(joined.status).toBe(MemberStatus.ACTIVE);

    // Revoke test on a second invite
    const inv2 = await memberService.inviteMember(
      orgCtx,
      actor,
      { email: 'revoked@acme.com', role: OrgRole.VIEWER_CLIENT },
      {},
    );
    const token2 = decodeURIComponent(emailProvider.sent[1]!.text.match(/token=([^\s]+)/)![1]!);
    await memberService.revokeInvitation(orgCtx, 'u-maya', inv2.id, {});
    expect(invites.get(inv2.id).status).toBe(InvitationStatus.REVOKED);

    await expect(
      memberService.acceptInvitation(
        {
          id: 'u-rev',
          email: 'revoked@acme.com',
          fullName: 'Rev',
          isSuperAdmin: false,
          sessionId: 's3',
        },
        token2,
        {},
      ),
    ).rejects.toThrow(GoneException);
  });
});
