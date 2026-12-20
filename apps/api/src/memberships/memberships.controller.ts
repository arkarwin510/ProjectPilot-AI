import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@projectpilot/shared-types';
import {
  CorrelationId,
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
  SkipOrgScope,
} from '../common/decorators/auth.decorators';
import {
  ActiveOrgContext,
  AuthenticatedUser,
  RequestWithContext,
} from '../common/types/request-context';
import {
  AcceptInvitationDto,
  InviteMemberDto,
  QueryMembersDto,
  UpdateMemberDto,
} from './dto/memberships.dto';
import { MembershipsService } from './memberships.service';

@ApiTags('Memberships & Invitations')
@ApiBearerAuth()
@Controller('memberships')
export class MembershipsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get()
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_READ)
  @ApiOperation({ summary: 'List paginated members of the active organization' })
  listMembers(@CurrentOrg() org: ActiveOrgContext, @Query() query: QueryMembersDto) {
    return this.membershipsService.listMembers(org.organizationId, query);
  }

  @Patch(':memberId')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_ROLE_UPDATE)
  @ApiOperation({ summary: 'Update a member role, status, or weekly capacity' })
  updateMember(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Body() dto: UpdateMemberDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.membershipsService.updateMember(org, user.id, memberId, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Delete(':memberId')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_REMOVE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a member from the active organization' })
  async removeMember(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('memberId', new ParseUUIDPipe()) memberId: string,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.membershipsService.removeMember(org, user.id, memberId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Get('invitations')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_INVITE)
  @ApiOperation({ summary: 'List invitations for the active organization' })
  listInvitations(@CurrentOrg() org: ActiveOrgContext) {
    return this.membershipsService.listInvitations(org.organizationId);
  }

  @Post('invitations')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_INVITE)
  @ApiOperation({ summary: 'Invite a member by email with an assigned role' })
  inviteMember(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InviteMemberDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.membershipsService.inviteMember(org, user, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Post('invitations/:invitationId/resend')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_INVITE)
  @ApiOperation({ summary: 'Rotate token and resend a pending or expired invitation' })
  resendInvitation(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.membershipsService.resendInvitation(org, user, invitationId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Delete('invitations/:invitationId')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_MEMBERS_INVITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a pending invitation' })
  async revokeInvitation(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ): Promise<void> {
    await this.membershipsService.revokeInvitation(org, user.id, invitationId, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Post('invitations/accept')
  @SkipOrgScope()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept an organization invitation using its single-use token' })
  acceptInvitation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AcceptInvitationDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.membershipsService.acceptInvitation(user, dto.token, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }
}
