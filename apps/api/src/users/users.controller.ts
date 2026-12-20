import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CorrelationId,
  CurrentUser,
  SkipOrgScope,
} from '../common/decorators/auth.decorators';
import { AuthenticatedUser, RequestWithContext } from '../common/types/request-context';
import { ChangePasswordDto, UpdateProfileDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@SkipOrgScope()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile and organization memberships' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getProfile(user.id);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user profile and preferences' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.usersService.updateProfile(user.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Patch('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Change password and revoke all other active sessions' })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.usersService.changePassword(user.id, user.sessionId, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }
}
