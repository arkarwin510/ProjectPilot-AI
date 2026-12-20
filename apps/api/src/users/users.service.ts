import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  MemberStatus,
  OrgRole,
  resolveRolePermissions,
  ThemePreference,
  UserProfileDto,
} from '@projectpilot/shared-types';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PasswordService } from '../auth/password.service';
import { PrismaService } from '../database/prisma.service';
import { ChangePasswordDto, UpdateProfileDto } from './dto/users.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.prisma.runInContext({ userId }, async (tx) =>
      tx.user.findFirst({
        where: { id: userId, deletedAt: null },
        include: {
          memberships: {
            where: {
              status: MemberStatus.ACTIVE,
              organization: { deletedAt: null },
            },
            include: {
              organization: {
                select: { id: true, name: true, slug: true, logoUrl: true },
              },
            },
            orderBy: { joinedAt: 'asc' },
          },
        },
      }),
    );

    if (!user) {
      throw new NotFoundException('User account not found.');
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      jobTitle: user.jobTitle,
      timezone: user.timezone,
      theme: user.theme as ThemePreference,
      isSuperAdmin: user.isSuperAdmin,
      createdAt: user.createdAt.toISOString(),
      organizations: user.memberships.map((m) => {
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
      }),
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<UserProfileDto> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.jobTitle !== undefined ? { jobTitle: dto.jobTitle.trim() || null } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
        ...(dto.theme !== undefined ? { theme: dto.theme } : {}),
      },
    });

    await this.auditLogs.record({
      actorId: userId,
      action: 'user.profile.updated',
      targetType: 'user',
      targetId: userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
      changes: { fields: Object.keys(dto) },
    });

    return this.getProfile(userId);
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId?: string },
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('User not found.');

    const valid = await this.passwordService.verify(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const nextHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: nextHash },
      });
      // Revoke all other sessions when password changes
      await tx.refreshSession.updateMany({
        where: { userId, revokedAt: null, id: { not: currentSessionId } },
        data: { revokedAt: new Date() },
      });
      await this.auditLogs.record(
        {
          actorId: userId,
          action: 'user.password.changed',
          targetType: 'user',
          targetId: userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );
    });
  }
}
