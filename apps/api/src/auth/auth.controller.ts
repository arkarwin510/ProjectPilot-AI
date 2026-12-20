import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import {
  CorrelationId,
  CurrentUser,
  Public,
  SkipOrgScope,
} from '../common/decorators/auth.decorators';
import { AuthenticatedUser, RequestWithContext } from '../common/types/request-context';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
} from './dto/auth.dto';

export const REFRESH_COOKIE_NAME = 'pp_refresh';

@ApiTags('Auth')
@SkipOrgScope()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Register a new user account' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: RequestWithContext,
    @Res({ passthrough: true }) res: Response,
    @CorrelationId() correlationId: string,
  ) {
    const { response, refreshToken } = await this.authService.register(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    this.setRefreshCookie(res, refreshToken);
    return this.isMobileClient(req) ? { ...response, refreshToken } : response;
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Sign in with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: RequestWithContext,
    @Res({ passthrough: true }) res: Response,
    @CorrelationId() correlationId: string,
  ) {
    const { response, refreshToken } = await this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    this.setRefreshCookie(res, refreshToken);
    return this.isMobileClient(req) ? { ...response, refreshToken } : response;
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh session and issue a new access JWT' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: RequestWithContext,
    @Res({ passthrough: true }) res: Response,
    @CorrelationId() correlationId: string,
  ) {
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const rawToken = this.isMobileClient(req) ? (dto.refreshToken ?? cookieToken) : cookieToken;

    const { response, refreshToken } = await this.authService.refresh(rawToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    this.setRefreshCookie(res, refreshToken);
    return this.isMobileClient(req) ? { ...response, refreshToken } : response;
  }

  @Post('logout')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out and revoke the current session' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithContext,
    @Res({ passthrough: true }) res: Response,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.authService.logout(user.id, user.sessionId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    this.clearRefreshCookie(res);
  }

  @Post('logout-all')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke all active sessions for the current user' })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithContext,
    @Res({ passthrough: true }) res: Response,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.authService.logoutAll(user.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    this.clearRefreshCookie(res);
  }

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions/devices for the current user' })
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listSessions(user.id, user.sessionId);
  }

  @Delete('sessions/:sessionId')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a specific active session' })
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.authService.revokeSession(user.id, sessionId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Post('password-reset/request')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Request a time-limited password reset email' })
  async requestPasswordReset(
    @Body() dto: ForgotPasswordDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    await this.authService.requestPasswordReset(dto.email, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    return {
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  @Post('password-reset/confirm')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Reset password using a single-use reset token' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    await this.authService.resetPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
    return { message: 'Your password has been updated. Please sign in with your new password.' };
  }

  private setRefreshCookie(res: Response, token: string): void {
    const secure = this.config.get<string>('COOKIE_SECURE', 'false') === 'true';
    const sameSite = this.config.get<'lax' | 'strict' | 'none'>('COOKIE_SAME_SITE', 'lax');
    const domain = this.config.get<string | undefined>('COOKIE_DOMAIN');
    const days = this.config.get<number>('REFRESH_TOKEN_TTL_DAYS', 30);

    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure,
      sameSite,
      path: '/api/v1/auth',
      maxAge: days * 24 * 60 * 60 * 1000,
      ...(domain ? { domain } : {}),
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
  }

  private isMobileClient(req: RequestWithContext): boolean {
    return req.headers['x-client-type'] === 'mobile';
  }
}
