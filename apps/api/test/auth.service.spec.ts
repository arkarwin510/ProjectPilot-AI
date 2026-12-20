import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from '../src/auth/auth.service';
import { PasswordService } from '../src/auth/password.service';
import { TokenService } from '../src/auth/token.service';
import { InMemoryEmailProvider } from '../src/common/mail/in-memory-email.provider';

describe('AuthService (unit)', () => {
  const users = new Map<string, any>();
  const sessions = new Map<string, any>();
  const resetTokens = new Map<string, any>();
  const auditEvents: any[] = [];

  const mockPrisma: any = {
    user: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.email) {
          for (const u of users.values()) if (u.email === where.email) return u;
          return null;
        }
        return users.get(where.id) ?? null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const u = { id: `u-${users.size + 1}`, isSuperAdmin: false, deletedAt: null, ...data };
        users.set(u.id, u);
        return u;
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const u = users.get(where.id);
        const next = { ...u, ...data };
        users.set(u.id, next);
        return next;
      }),
    },
    refreshSession: {
      create: jest.fn(async ({ data }: any) => {
        const s = {
          id: `s-${sessions.size + 1}`,
          revokedAt: null,
          lastUsedAt: new Date(),
          createdAt: new Date(),
          ...data,
        };
        sessions.set(s.id, s);
        return s;
      }),
      findUnique: jest.fn(async ({ where, include }: any) => {
        for (const s of sessions.values()) {
          if (s.tokenHash === where.tokenHash) {
            return include?.user ? { ...s, user: users.get(s.userId) } : s;
          }
        }
        return null;
      }),
      findMany: jest.fn(async ({ where }: any) =>
        Array.from(sessions.values()).filter(
          (s) => s.userId === where.userId && s.revokedAt === null && s.expiresAt > new Date(),
        ),
      ),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, s] of sessions.entries()) {
          const matchId = where.id ? s.id === where.id : true;
          const matchUser = where.userId ? s.userId === where.userId : true;
          const matchFamily = where.familyId ? s.familyId === where.familyId : true;
          const matchRevoked = where.revokedAt === null ? s.revokedAt === null : true;
          if (matchId && matchUser && matchFamily && matchRevoked) {
            sessions.set(id, { ...s, ...data });
            count++;
          }
        }
        return { count };
      }),
    },
    passwordResetToken: {
      create: jest.fn(async ({ data }: any) => {
        const r = { id: `r-${resetTokens.size + 1}`, usedAt: null, ...data };
        resetTokens.set(r.id, r);
        return r;
      }),
      findUnique: jest.fn(async ({ where, include }: any) => {
        for (const r of resetTokens.values()) {
          if (r.tokenHash === where.tokenHash) {
            return include?.user ? { ...r, user: users.get(r.userId) } : r;
          }
        }
        return null;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const r = resetTokens.get(where.id);
        if (!r || (where.usedAt === null && r.usedAt !== null)) return { count: 0 };
        resetTokens.set(r.id, { ...r, ...data });
        return { count: 1 };
      }),
    },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };

  const mockConfig = new ConfigService({
    JWT_ACCESS_SECRET: 'unit_test_secret_minimum_32_characters_long',
    JWT_ACCESS_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 30,
    PASSWORD_RESET_TTL_MINUTES: 30,
    BCRYPT_ROUNDS: 4,
    WEB_URL: 'http://localhost:4200',
  });

  const passwordService = new PasswordService(mockConfig);
  const tokenService = new TokenService(new JwtService({}), mockConfig);
  const emailProvider = new InMemoryEmailProvider();
  const mockAuditLogs: any = {
    record: jest.fn(async (entry: any) => {
      auditEvents.push(entry);
    }),
  };
  const mockUsersService: any = {
    getProfile: jest.fn(async (id: string) => {
      const u = users.get(id);
      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        avatarUrl: null,
        jobTitle: u.jobTitle ?? null,
        timezone: 'UTC',
        theme: 'SYSTEM',
        isSuperAdmin: false,
        createdAt: new Date().toISOString(),
        organizations: [],
      };
    }),
  };

  const authService = new AuthService(
    mockPrisma,
    passwordService,
    tokenService,
    mockUsersService,
    mockAuditLogs,
    mockConfig,
    emailProvider,
  );

  beforeEach(() => {
    users.clear();
    sessions.clear();
    resetTokens.clear();
    auditEvents.length = 0;
    emailProvider.clear();
    jest.clearAllMocks();
  });

  it('registers a new user, hashes password, and rejects duplicate email', async () => {
    const result = await authService.register(
      { email: 'Alice@Example.com', password: 'Password1!', fullName: 'Alice Dev' },
      { ipAddress: '127.0.0.1', userAgent: 'Chrome/120' },
    );

    expect(result.response.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    const stored = Array.from(users.values())[0];
    expect(stored.email).toBe('alice@example.com');
    expect(stored.passwordHash).not.toBe('Password1!');
    expect(await passwordService.verify('Password1!', stored.passwordHash)).toBe(true);

    await expect(
      authService.register(
        { email: 'alice@example.com', password: 'Password1!', fullName: 'Duplicate' },
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects wrong password on login and logs failed attempt', async () => {
    await authService.register(
      { email: 'bob@example.com', password: 'Password1!', fullName: 'Bob' },
      {},
    );

    await expect(
      authService.login({ email: 'bob@example.com', password: 'WrongPassword!' }, {}),
    ).rejects.toThrow(UnauthorizedException);

    expect(auditEvents.some((e) => e.action === 'auth.login.failed')).toBe(true);
  });

  it('rotates refresh token and revokes entire session family on reuse', async () => {
    const initial = await authService.register(
      { email: 'carol@example.com', password: 'Password1!', fullName: 'Carol' },
      {},
    );

    const rotated = await authService.refresh(initial.refreshToken, {});
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    // Reusing the OLD refresh token must trigger reuse detection and revoke the NEW session too
    await expect(authService.refresh(initial.refreshToken, {})).rejects.toThrow(
      UnauthorizedException,
    );

    expect(auditEvents.some((e) => e.action === 'auth.refresh.reuse_detected')).toBe(true);
    const activeSessions = Array.from(sessions.values()).filter((s) => s.revokedAt === null);
    expect(activeSessions).toHaveLength(0);
  });

  it('delivers password reset email, resets password, and revokes all existing sessions', async () => {
    const reg = await authService.register(
      { email: 'dave@example.com', password: 'OldPassword1', fullName: 'Dave' },
      {},
    );
    expect(reg.refreshToken).toBeTruthy();

    await authService.requestPasswordReset('dave@example.com', {});
    expect(emailProvider.sent).toHaveLength(1);

    const match = emailProvider.sent[0]!.text.match(/token=([^\s]+)/);
    expect(match).not.toBeNull();
    const rawToken = decodeURIComponent(match![1]!);

    await authService.resetPassword({ token: rawToken, newPassword: 'NewPassword2' }, {});

    // Old sessions revoked
    expect(Array.from(sessions.values()).every((s) => s.revokedAt !== null)).toBe(true);

    // Token cannot be reused
    await expect(
      authService.resetPassword({ token: rawToken, newPassword: 'NewPassword3' }, {}),
    ).rejects.toThrow(BadRequestException);

    // New password works, old password fails
    await expect(
      authService.login({ email: 'dave@example.com', password: 'OldPassword1' }, {}),
    ).rejects.toThrow(UnauthorizedException);

    const loginRes = await authService.login(
      { email: 'dave@example.com', password: 'NewPassword2' },
      {},
    );
    expect(loginRes.response.accessToken).toBeTruthy();
  });

  it('does not leak user existence during password reset request', async () => {
    await authService.requestPasswordReset('nonexistent@example.com', {});
    expect(emailProvider.sent).toHaveLength(0);
  });
});
