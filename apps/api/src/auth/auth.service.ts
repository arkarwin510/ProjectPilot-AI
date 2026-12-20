import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { AuthResponseDto, SessionDto } from '@projectpilot/shared-types';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { EMAIL_PROVIDER, EmailProvider } from '../common/mail/email-provider.interface';
import { PrismaService } from '../database/prisma.service';
import { UsersService } from '../users/users.service';
import { LoginDto, RegisterDto, ResetPasswordDto } from './dto/auth.dto';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

export interface AuthSessionResult {
  response: AuthResponseDto;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly usersService: UsersService,
    private readonly auditLogs: AuditLogsService,
    private readonly config: ConfigService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email address already exists.');
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const { raw: refreshToken, hash: tokenHash } = this.tokenService.generateOpaqueToken();
    const familyId = randomUUID();

    const { user, session } = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName.trim(),
          jobTitle: dto.jobTitle?.trim() || null,
        },
      });

      const createdSession = await tx.refreshSession.create({
        data: {
          userId: createdUser.id,
          tokenHash,
          familyId,
          deviceLabel: this.parseDeviceLabel(meta.userAgent),
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
          expiresAt: this.tokenService.getRefreshExpiryDate(),
        },
      });

      await this.auditLogs.record(
        {
          actorId: createdUser.id,
          action: 'auth.registered',
          targetType: 'user',
          targetId: createdUser.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );

      return { user: createdUser, session: createdSession };
    });

    const accessToken = await this.tokenService.signAccessToken({
      sub: user.id,
      email: user.email,
      sid: session.id,
      isSuperAdmin: user.isSuperAdmin,
    });

    const profile = await this.usersService.getProfile(user.id);
    return { response: { accessToken, user: profile }, refreshToken };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthSessionResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordValid = await this.passwordService.verify(dto.password, user.passwordHash);
    if (!passwordValid) {
      await this.auditLogs.record({
        actorId: user.id,
        action: 'auth.login.failed',
        targetType: 'user',
        targetId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      throw new UnauthorizedException('Invalid email or password.');
    }

    const { raw: refreshToken, hash: tokenHash } = this.tokenService.generateOpaqueToken();
    const session = await this.prisma.refreshSession.create({
      data: {
        userId: user.id,
        tokenHash,
        familyId: randomUUID(),
        deviceLabel: this.parseDeviceLabel(meta.userAgent),
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent?.slice(0, 500) ?? null,
        expiresAt: this.tokenService.getRefreshExpiryDate(),
      },
    });

    await this.auditLogs.record({
      actorId: user.id,
      action: 'auth.login.succeeded',
      targetType: 'session',
      targetId: session.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });

    const accessToken = await this.tokenService.signAccessToken({
      sub: user.id,
      email: user.email,
      sid: session.id,
      isSuperAdmin: user.isSuperAdmin,
    });

    const profile = await this.usersService.getProfile(user.id);
    return { response: { accessToken, user: profile }, refreshToken };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is missing.');
    }

    const tokenHash = this.tokenService.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, email: true, isSuperAdmin: true, deletedAt: true },
        },
      },
    });

    if (!existing) {
      throw new UnauthorizedException('Refresh token is invalid.');
    }

    // Token reuse detection: if an already-revoked token is presented, revoke the entire family
    if (existing.revokedAt) {
      await this.prisma.refreshSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditLogs.record({
        actorId: existing.userId,
        action: 'auth.refresh.reuse_detected',
        targetType: 'session_family',
        targetId: existing.familyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      });
      this.logger.warn(`Refresh token reuse detected for user=${existing.userId}`);
      throw new UnauthorizedException(
        'Session invalidated due to token reuse. Please sign in again.',
      );
    }

    if (existing.expiresAt <= new Date() || existing.user.deletedAt) {
      throw new UnauthorizedException('Refresh token has expired.');
    }

    const { raw: nextRefreshToken, hash: nextHash } = this.tokenService.generateOpaqueToken();

    const nextSession = await this.prisma.$transaction(async (tx) => {
      // Conditional revoke guarantees atomic single-use rotation under race conditions
      const revoked = await tx.refreshSession.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date(), lastUsedAt: new Date() },
      });
      if (revoked.count === 0) {
        throw new UnauthorizedException('Refresh token was already rotated.');
      }

      return tx.refreshSession.create({
        data: {
          userId: existing.userId,
          tokenHash: nextHash,
          familyId: existing.familyId,
          deviceLabel: this.parseDeviceLabel(meta.userAgent) ?? existing.deviceLabel,
          ipAddress: meta.ipAddress ?? existing.ipAddress,
          userAgent: meta.userAgent?.slice(0, 500) ?? existing.userAgent,
          expiresAt: this.tokenService.getRefreshExpiryDate(),
        },
      });
    });

    const accessToken = await this.tokenService.signAccessToken({
      sub: existing.user.id,
      email: existing.user.email,
      sid: nextSession.id,
      isSuperAdmin: existing.user.isSuperAdmin,
    });

    const profile = await this.usersService.getProfile(existing.user.id);
    return { response: { accessToken, user: profile }, refreshToken: nextRefreshToken };
  }

  async logout(userId: string, sessionId: string, meta: RequestMeta): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditLogs.record({
      actorId: userId,
      action: 'auth.logout',
      targetType: 'session',
      targetId: sessionId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });
  }

  async logoutAll(userId: string, meta: RequestMeta): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditLogs.record({
      actorId: userId,
      action: 'auth.logout_all',
      targetType: 'user',
      targetId: userId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionDto[]> {
    const sessions = await this.prisma.refreshSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastUsedAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      deviceLabel: s.deviceLabel,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      isCurrent: s.id === currentSessionId,
    }));
  }

  async revokeSession(userId: string, sessionId: string, meta: RequestMeta): Promise<void> {
    const result = await this.prisma.refreshSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) {
      throw new NotFoundException('Active session not found.');
    }

    await this.auditLogs.record({
      actorId: userId,
      action: 'auth.session.revoked',
      targetType: 'session',
      targetId: sessionId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });
  }

  async requestPasswordReset(emailInput: string, meta: RequestMeta): Promise<void> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Always return cleanly to prevent email enumeration
    if (!user || user.deletedAt) return;

    const { raw, hash } = this.tokenService.generateOpaqueToken();
    const expiresAt = this.tokenService.getPasswordResetExpiryDate();

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        expiresAt,
      },
    });

    const webUrl = this.config.get<string>('WEB_URL', 'http://localhost:4200');
    const resetLink = `${webUrl}/reset-password?token=${encodeURIComponent(raw)}`;

    try {
      await this.emailProvider.send({
        to: user.email,
        subject: 'Reset your ProjectPilot AI password',
        text: `Use this link to reset your password (expires soon): ${resetLink}`,
        html: `<p>Hi ${escapeHtml(user.fullName)},</p><p>We received a request to reset your ProjectPilot AI password.</p><p><a href="${resetLink}">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      });
    } catch (err) {
      this.logger.warn(
        `Password reset email failed to deliver (check SMTP/Mailpit): ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    await this.auditLogs.record({
      actorId: user.id,
      action: 'auth.password_reset.requested',
      targetType: 'user',
      targetId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      correlationId: meta.correlationId,
    });
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta): Promise<void> {
    const tokenHash = this.tokenService.hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, deletedAt: true } } },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date() || record.user.deletedAt) {
      throw new BadRequestException('Password reset token is invalid or expired.');
    }

    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      const marked = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (marked.count === 0) {
        throw new BadRequestException('Password reset token has already been used.');
      }

      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      });

      // Invalidate all existing sessions after password reset
      await tx.refreshSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditLogs.record(
        {
          actorId: record.userId,
          action: 'auth.password_reset.completed',
          targetType: 'user',
          targetId: record.userId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        },
        tx,
      );
    });
  }

  private parseDeviceLabel(userAgent?: string): string | null {
    if (!userAgent) return null;
    if (/Edg\//i.test(userAgent)) return 'Microsoft Edge';
    if (/Chrome\//i.test(userAgent)) return 'Google Chrome';
    if (/Firefox\//i.test(userAgent)) return 'Mozilla Firefox';
    if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) return 'Safari';
    return userAgent.slice(0, 60);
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
