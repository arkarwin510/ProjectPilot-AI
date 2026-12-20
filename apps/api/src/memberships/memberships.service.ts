import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import {
  InvitationDto,
  InvitationStatus,
  MemberStatus,
  OrganizationMemberDto,
  OrgRole,
  PaginatedResponse,
  ROLE_LABELS,
  UserOrganizationMembershipDto,
  resolveRolePermissions,
} from '@projectpilot/shared-types';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { TokenService } from '../auth/token.service';
import { buildPaginationMeta } from '../common/dto/pagination.dto';
import { EMAIL_PROVIDER, EmailProvider } from '../common/mail/email-provider.interface';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { InviteMemberDto, QueryMembersDto, UpdateMemberDto } from './dto/memberships.dto';

@Injectable()
export class MembershipsService {
  private readonly logger = new Logger(MembershipsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
    private readonly auditLogs: AuditLogsService,
    private readonly config: ConfigService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {}

  async listMembers(
    organizationId: string,
    query: QueryMembersDto,
  ): Promise<PaginatedResponse<OrganizationMemberDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.OrganizationMemberWhereInput = {
      organizationId,
      status: query.status ?? { not: MemberStatus.REMOVED },
      ...(query.role ? { role: query.role } : {}),
      ...(query.search
        ? {
            user: {
              OR: [
                { fullName: { contains: query.search, mode: 'insensitive' } },
                { email: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [rows, total] = await this.prisma.runInContext({ organizationId }, async (tx) =>
      Promise.all([
        tx.organizationMember.findMany({
          where,
          skip,
          take: query.limit,
          orderBy: { joinedAt: query.sortOrder },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
                avatarUrl: true,
                jobTitle: true,
              },
            },
          },
        }),
        tx.organizationMember.count({ where }),
      ]),
    );

    return {
      data: rows.map((m) => ({
        id: m.id,
        userId: m.userId,
        email: m.user.email,
        fullName: m.user.fullName,
        avatarUrl: m.user.avatarUrl,
        jobTitle: m.user.jobTitle,
        role: m.role as OrgRole,
        status: m.status as MemberStatus,
        weeklyCapacityHours: Number(m.weeklyCapacityHours),
        joinedAt: m.joinedAt.toISOString(),
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async updateMember(
    org: ActiveOrgContext,
    actorId: string,
    memberId: string,
    dto: UpdateMemberDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<OrganizationMemberDto> {
    const updated = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const target = await tx.organizationMember.findFirst({
          where: { id: memberId, organizationId: org.organizationId },
          include: {
            user: {
              select: { id: true, email: true, fullName: true, avatarUrl: true, jobTitle: true },
            },
          },
        });

        if (!target || target.status === MemberStatus.REMOVED) {
          throw new NotFoundException('Organization member not found.');
        }

        const demotingAdmin =
          target.role === OrgRole.ORG_ADMIN &&
          ((dto.role !== undefined && dto.role !== OrgRole.ORG_ADMIN) ||
            (dto.status !== undefined && dto.status !== MemberStatus.ACTIVE));

        if (demotingAdmin) {
          const activeAdmins = await tx.organizationMember.count({
            where: {
              organizationId: org.organizationId,
              role: OrgRole.ORG_ADMIN,
              status: MemberStatus.ACTIVE,
            },
          });
          if (activeAdmins <= 1) {
            throw new BadRequestException(
              'Cannot demote or suspend the last active Organization Admin.',
            );
          }
        }

        const next = await tx.organizationMember.update({
          where: { id: target.id },
          data: {
            ...(dto.role !== undefined ? { role: dto.role } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
            ...(dto.weeklyCapacityHours !== undefined
              ? { weeklyCapacityHours: dto.weeklyCapacityHours }
              : {}),
          },
          include: {
            user: {
              select: { id: true, email: true, fullName: true, avatarUrl: true, jobTitle: true },
            },
          },
        });

        await this.auditLogs.record(
          {
            organizationId: org.organizationId,
            actorId,
            action: 'membership.updated',
            targetType: 'organization_member',
            targetId: next.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            correlationId: meta.correlationId,
            changes: {
              previousRole: target.role,
              nextRole: next.role,
              previousStatus: target.status,
              nextStatus: next.status,
            },
          },
          tx,
        );

        return next;
      },
    );

    return {
      id: updated.id,
      userId: updated.userId,
      email: updated.user.email,
      fullName: updated.user.fullName,
      avatarUrl: updated.user.avatarUrl,
      jobTitle: updated.user.jobTitle,
      role: updated.role as OrgRole,
      status: updated.status as MemberStatus,
      weeklyCapacityHours: Number(updated.weeklyCapacityHours),
      joinedAt: updated.joinedAt.toISOString(),
    };
  }

  async removeMember(
    org: ActiveOrgContext,
    actorId: string,
    memberId: string,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<void> {
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const target = await tx.organizationMember.findFirst({
        where: { id: memberId, organizationId: org.organizationId },
      });

      if (!target || target.status === MemberStatus.REMOVED) {
        throw new NotFoundException('Organization member not found.');
      }

      if (target.role === OrgRole.ORG_ADMIN && target.status === MemberStatus.ACTIVE) {
        const activeAdmins = await tx.organizationMember.count({
          where: {
            organizationId: org.organizationId,
            role: OrgRole.ORG_ADMIN,
            status: MemberStatus.ACTIVE,
          },
        });
        if (activeAdmins <= 1) {
          throw new BadRequestException('Cannot remove the last active Organization Admin.');
        }
      }

      await tx.organizationMember.update({
        where: { id: target.id },
        data: { status: MemberStatus.REMOVED },
      });

      await this.auditLogs.record(
        {
          organizationId: org.organizationId,
          actorId,
          action: 'membership.removed',
          targetType: 'organization_member',
          targetId: target.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
          changes: { removedUserId: target.userId, previousRole: target.role },
        },
        tx,
      );
    });
  }

  async inviteMember(
    org: ActiveOrgContext,
    actor: AuthenticatedUser,
    dto: InviteMemberDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<InvitationDto> {
    const email = dto.email.trim().toLowerCase();
    const { raw, hash } = this.tokenService.generateOpaqueToken();
    const ttlDays = this.config.get<number>('INVITATION_TTL_DAYS', 7);
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    const { invite, orgName } = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const existingUser = await tx.user.findUnique({ where: { email } });
        if (existingUser) {
          const activeMember = await tx.organizationMember.findFirst({
            where: {
              organizationId: org.organizationId,
              userId: existingUser.id,
              status: MemberStatus.ACTIVE,
            },
          });
          if (activeMember) {
            throw new ConflictException(
              'That user is already an active member of this organization.',
            );
          }
        }

        const existingInvite = await tx.organizationInvitation.findFirst({
          where: {
            organizationId: org.organizationId,
            email,
            status: InvitationStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
        });
        if (existingInvite) {
          throw new ConflictException(
            'A pending invitation already exists for this email address.',
          );
        }

        // Expire any stale pending invite for this email before creating a fresh one
        await tx.organizationInvitation.updateMany({
          where: {
            organizationId: org.organizationId,
            email,
            status: InvitationStatus.PENDING,
            expiresAt: { lte: new Date() },
          },
          data: { status: InvitationStatus.EXPIRED },
        });

        const organization = await tx.organization.findUniqueOrThrow({
          where: { id: org.organizationId },
          select: { name: true },
        });

        const created = await tx.organizationInvitation.create({
          data: {
            organizationId: org.organizationId,
            email,
            role: dto.role,
            tokenHash: hash,
            invitedById: actor.id,
            status: InvitationStatus.PENDING,
            expiresAt,
          },
          include: {
            invitedBy: { select: { id: true, fullName: true, email: true } },
          },
        });

        await this.auditLogs.record(
          {
            organizationId: org.organizationId,
            actorId: actor.id,
            action: 'invitation.created',
            targetType: 'organization_invitation',
            targetId: created.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            correlationId: meta.correlationId,
            changes: { email, role: dto.role },
          },
          tx,
        );

        return { invite: created, orgName: organization.name };
      },
    );

    await this.sendInviteEmail(email, orgName, dto.role, actor.fullName, raw, ttlDays);

    return this.toInvitationDto(invite);
  }

  async listInvitations(organizationId: string): Promise<InvitationDto[]> {
    const rows = await this.prisma.runInContext({ organizationId }, async (tx) =>
      tx.organizationInvitation.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        include: {
          invitedBy: { select: { id: true, fullName: true, email: true } },
        },
        take: 100,
      }),
    );

    return rows.map((r) => this.toInvitationDto(r));
  }

  async resendInvitation(
    org: ActiveOrgContext,
    actor: AuthenticatedUser,
    invitationId: string,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<InvitationDto> {
    const { raw, hash } = this.tokenService.generateOpaqueToken();
    const ttlDays = this.config.get<number>('INVITATION_TTL_DAYS', 7);
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    const { invite, orgName } = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const existing = await tx.organizationInvitation.findFirst({
          where: { id: invitationId, organizationId: org.organizationId },
        });
        if (!existing) {
          throw new NotFoundException('Invitation not found.');
        }
        if (
          existing.status !== InvitationStatus.PENDING &&
          existing.status !== InvitationStatus.EXPIRED
        ) {
          throw new BadRequestException('Only pending or expired invitations can be resent.');
        }

        const organization = await tx.organization.findUniqueOrThrow({
          where: { id: org.organizationId },
          select: { name: true },
        });

        const updated = await tx.organizationInvitation.update({
          where: { id: existing.id },
          data: {
            tokenHash: hash,
            status: InvitationStatus.PENDING,
            expiresAt,
          },
          include: {
            invitedBy: { select: { id: true, fullName: true, email: true } },
          },
        });

        await this.auditLogs.record(
          {
            organizationId: org.organizationId,
            actorId: actor.id,
            action: 'invitation.resent',
            targetType: 'organization_invitation',
            targetId: updated.id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            correlationId: meta.correlationId,
          },
          tx,
        );

        return { invite: updated, orgName: organization.name };
      },
    );

    await this.sendInviteEmail(
      invite.email,
      orgName,
      invite.role as OrgRole,
      actor.fullName,
      raw,
      ttlDays,
    );

    return this.toInvitationDto(invite);
  }

  async revokeInvitation(
    org: ActiveOrgContext,
    actorId: string,
    invitationId: string,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<void> {
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.organizationInvitation.findFirst({
        where: { id: invitationId, organizationId: org.organizationId },
      });
      if (!existing) {
        throw new NotFoundException('Invitation not found.');
      }
      if (existing.status !== InvitationStatus.PENDING) {
        throw new BadRequestException('Only pending invitations can be revoked.');
      }

      await tx.organizationInvitation.update({
        where: { id: existing.id },
        data: { status: InvitationStatus.REVOKED },
      });

      await this.auditLogs.record(
        {
          organizationId: org.organizationId,
          actorId,
          action: 'invitation.revoked',
          targetType: 'organization_invitation',
          targetId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );
    });
  }

  async acceptInvitation(
    user: AuthenticatedUser,
    rawToken: string,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<UserOrganizationMembershipDto> {
    const tokenHash = this.tokenService.hashToken(rawToken);

    const membership = await this.prisma.runAsSystem('invitation:accept_by_token', async (tx) => {
      const invite = await tx.organizationInvitation.findUnique({
        where: { tokenHash },
        include: {
          organization: {
            select: { id: true, name: true, slug: true, logoUrl: true, deletedAt: true },
          },
        },
      });

      if (!invite || invite.organization.deletedAt) {
        throw new NotFoundException('Invitation was not found.');
      }
      if (invite.status === InvitationStatus.REVOKED) {
        throw new GoneException('This invitation has been revoked.');
      }
      if (invite.status === InvitationStatus.ACCEPTED) {
        throw new ConflictException('This invitation has already been accepted.');
      }
      if (invite.status === InvitationStatus.EXPIRED || invite.expiresAt <= new Date()) {
        await tx.organizationInvitation.update({
          where: { id: invite.id },
          data: { status: InvitationStatus.EXPIRED },
        });
        throw new GoneException('This invitation has expired.');
      }

      if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
        throw new ForbiddenException(
          'This invitation was sent to a different email address. Sign in with the invited email.',
        );
      }

      const claimed = await tx.organizationInvitation.updateMany({
        where: { id: invite.id, status: InvitationStatus.PENDING },
        data: { status: InvitationStatus.ACCEPTED, acceptedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Invitation has already been processed.');
      }

      const createdMember = await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invite.organizationId,
            userId: user.id,
          },
        },
        update: {
          role: invite.role,
          status: MemberStatus.ACTIVE,
          joinedAt: new Date(),
        },
        create: {
          organizationId: invite.organizationId,
          userId: user.id,
          role: invite.role,
          status: MemberStatus.ACTIVE,
        },
      });

      await this.auditLogs.record(
        {
          organizationId: invite.organizationId,
          actorId: user.id,
          action: 'invitation.accepted',
          targetType: 'organization_invitation',
          targetId: invite.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
          changes: { role: invite.role },
        },
        tx,
      );

      return { createdMember, org: invite.organization };
    });

    const role = membership.createdMember.role as OrgRole;
    return {
      organizationId: membership.org.id,
      name: membership.org.name,
      slug: membership.org.slug,
      logoUrl: membership.org.logoUrl,
      role,
      status: membership.createdMember.status as MemberStatus,
      permissions: resolveRolePermissions(role),
    };
  }

  private async sendInviteEmail(
    email: string,
    orgName: string,
    role: OrgRole,
    inviterName: string,
    rawToken: string,
    ttlDays: number,
  ): Promise<void> {
    const webUrl = this.config.get<string>('WEB_URL', 'http://localhost:4200');
    const acceptUrl = `${webUrl}/invitations/accept?token=${encodeURIComponent(rawToken)}`;
    const roleLabel = ROLE_LABELS[role];

    try {
      await this.emailProvider.send({
        to: email,
        subject: `You're invited to join ${orgName} on ProjectPilot AI`,
        text: `${inviterName} invited you to join ${orgName} as ${roleLabel}. Accept within ${ttlDays} days: ${acceptUrl}`,
        html: `<p>${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(orgName)}</strong> as <strong>${escapeHtml(roleLabel)}</strong>.</p><p><a href="${acceptUrl}">Accept Invitation</a></p><p>This invitation expires in ${ttlDays} days.</p>`,
      });
    } catch (err) {
      this.logger.warn(
        `Invitation email delivery failed (check SMTP/Mailpit): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private toInvitationDto(invite: {
    id: string;
    email: string;
    role: string;
    status: string;
    expiresAt: Date;
    acceptedAt: Date | null;
    createdAt: Date;
    invitedBy: { id: string; fullName: string; email: string };
  }): InvitationDto {
    const effectiveStatus =
      invite.status === InvitationStatus.PENDING && invite.expiresAt <= new Date()
        ? InvitationStatus.EXPIRED
        : (invite.status as InvitationStatus);

    return {
      id: invite.id,
      email: invite.email,
      role: invite.role as OrgRole,
      status: effectiveStatus,
      expiresAt: invite.expiresAt.toISOString(),
      acceptedAt: invite.acceptedAt?.toISOString() ?? null,
      createdAt: invite.createdAt.toISOString(),
      invitedBy: invite.invitedBy,
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
