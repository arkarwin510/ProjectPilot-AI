import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AdminOrganizationSummaryDto,
  AIProviderPreference,
  InvitationStatus,
  MemberStatus,
  OrganizationDetailDto,
  OrgRole,
  PaginatedResponse,
  resolveRolePermissions,
  UserOrganizationMembershipDto,
} from '@projectpilot/shared-types';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination.dto';
import { ActiveOrgContext } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organizations.dto';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listForUser(userId: string): Promise<UserOrganizationMembershipDto[]> {
    const memberships = await this.prisma.runInContext({ userId }, async (tx) =>
      tx.organizationMember.findMany({
        where: {
          userId,
          status: MemberStatus.ACTIVE,
          organization: { deletedAt: null },
        },
        include: {
          organization: {
            select: { id: true, name: true, slug: true, logoUrl: true },
          },
        },
        orderBy: { joinedAt: 'asc' },
      }),
    );

    return memberships.map((m) => {
      const role = m.role as OrgRole;
      return {
        organizationId: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        logoUrl: m.organization.logoUrl,
        role,
        status: m.status as MemberStatus,
        permissions: resolveRolePermissions(role),
      };
    });
  }

  async create(
    userId: string,
    dto: CreateOrganizationDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<OrganizationDetailDto> {
    const baseSlug = dto.slug ? dto.slug.toLowerCase() : slugify(dto.name);
    if (!baseSlug || baseSlug.length < 2) {
      throw new ConflictException('Organization name cannot be converted into a valid slug.');
    }

    const existingSlug = await this.prisma.organization.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new ConflictException(`Organization slug "${baseSlug}" is already taken.`);
    }

    const created = await this.prisma.runAsSystem('org:create_with_admin_member', async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: dto.name.trim(),
          slug: baseSlug,
          description: dto.description?.trim() || null,
          defaultCurrency: dto.defaultCurrency ?? 'USD',
          defaultTimezone: dto.defaultTimezone?.trim() || 'UTC',
          weeklyWorkHours: dto.weeklyWorkHours ?? 40,
        },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId,
          role: OrgRole.ORG_ADMIN,
          status: MemberStatus.ACTIVE,
          weeklyCapacityHours: dto.weeklyWorkHours ?? 40,
        },
      });

      await this.auditLogs.record(
        {
          organizationId: org.id,
          actorId: userId,
          action: 'organization.created',
          targetType: 'organization',
          targetId: org.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
          changes: { name: org.name, slug: org.slug },
        },
        tx,
      );

      return org;
    });

    return {
      id: created.id,
      name: created.name,
      slug: created.slug,
      description: created.description,
      logoUrl: created.logoUrl,
      defaultCurrency: created.defaultCurrency,
      defaultTimezone: created.defaultTimezone,
      weeklyWorkHours: Number(created.weeklyWorkHours),
      aiProvider: created.aiProvider as AIProviderPreference,
      aiMonthlyTokenLimit: created.aiMonthlyTokenLimit,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
      memberCount: 1,
      pendingInvitationCount: 0,
      currentUserRole: OrgRole.ORG_ADMIN,
      currentUserPermissions: resolveRolePermissions(OrgRole.ORG_ADMIN),
    };
  }

  async getCurrent(orgContext: ActiveOrgContext): Promise<OrganizationDetailDto> {
    const [org, memberCount, pendingInvitationCount] = await this.prisma.runInContext(
      { organizationId: orgContext.organizationId },
      async (tx) =>
        Promise.all([
          tx.organization.findFirst({
            where: { id: orgContext.organizationId, deletedAt: null },
          }),
          tx.organizationMember.count({
            where: { organizationId: orgContext.organizationId, status: MemberStatus.ACTIVE },
          }),
          tx.organizationInvitation.count({
            where: {
              organizationId: orgContext.organizationId,
              status: InvitationStatus.PENDING,
              expiresAt: { gt: new Date() },
            },
          }),
        ]),
    );

    if (!org) {
      throw new NotFoundException('Organization not found.');
    }

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      description: org.description,
      logoUrl: org.logoUrl,
      defaultCurrency: org.defaultCurrency,
      defaultTimezone: org.defaultTimezone,
      weeklyWorkHours: Number(org.weeklyWorkHours),
      aiProvider: org.aiProvider as AIProviderPreference,
      aiMonthlyTokenLimit: org.aiMonthlyTokenLimit,
      createdAt: org.createdAt.toISOString(),
      updatedAt: org.updatedAt.toISOString(),
      memberCount,
      pendingInvitationCount,
      currentUserRole: orgContext.role,
      currentUserPermissions: orgContext.permissions,
    };
  }

  async updateCurrent(
    orgContext: ActiveOrgContext,
    actorId: string,
    dto: UpdateOrganizationDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<OrganizationDetailDto> {
    await this.prisma.runInContext({ organizationId: orgContext.organizationId }, async (tx) => {
      await tx.organization.update({
        where: { id: orgContext.organizationId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.defaultCurrency !== undefined ? { defaultCurrency: dto.defaultCurrency } : {}),
          ...(dto.defaultTimezone !== undefined
            ? { defaultTimezone: dto.defaultTimezone.trim() }
            : {}),
          ...(dto.weeklyWorkHours !== undefined ? { weeklyWorkHours: dto.weeklyWorkHours } : {}),
          ...(dto.aiProvider !== undefined ? { aiProvider: dto.aiProvider } : {}),
          ...(dto.aiMonthlyTokenLimit !== undefined
            ? { aiMonthlyTokenLimit: dto.aiMonthlyTokenLimit }
            : {}),
        },
      });

      await this.auditLogs.record(
        {
          organizationId: orgContext.organizationId,
          actorId,
          action: 'organization.updated',
          targetType: 'organization',
          targetId: orgContext.organizationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
          changes: { fields: Object.keys(dto) },
        },
        tx,
      );
    });

    return this.getCurrent(orgContext);
  }

  async listAllForPlatformAdmin(
    actorId: string,
    query: PaginationQueryDto,
    correlationId: string,
  ): Promise<PaginatedResponse<AdminOrganizationSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' as const } },
            { slug: { contains: query.search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [orgs, total] = await this.prisma.runAsSystem(
      'super_admin:organizations:read',
      async (tx) => {
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'platform.organizations.viewed',
            targetType: 'organizations',
            correlationId,
          },
        });

        return Promise.all([
          tx.organization.findMany({
            where,
            skip,
            take: query.limit,
            orderBy: { createdAt: query.sortOrder },
            include: {
              _count: {
                select: { members: { where: { status: MemberStatus.ACTIVE } } },
              },
            },
          }),
          tx.organization.count({ where }),
        ]);
      },
    );

    return {
      data: orgs.map((o) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
        memberCount: o._count.members,
        defaultCurrency: o.defaultCurrency,
        aiProvider: o.aiProvider as AIProviderPreference,
        createdAt: o.createdAt.toISOString(),
        deletedAt: o.deletedAt?.toISOString() ?? null,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
