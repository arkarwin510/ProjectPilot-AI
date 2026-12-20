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
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@projectpilot/shared-types';
import { CurrentOrg, RequirePermissions } from '../common/decorators/auth.decorators';
import { ActiveOrgContext } from '../common/types/request-context';
import { CreateTeamDto, TeamsService, UpdateTeamDto } from './teams.service';

@ApiTags('Teams')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @RequirePermissions(Permission.ORG_MEMBERS_READ)
  @ApiOperation({ summary: 'List teams and their members in the active organization' })
  list(@CurrentOrg() org: ActiveOrgContext) {
    return this.teamsService.list(org.organizationId);
  }

  @Post()
  @RequirePermissions(Permission.TEAM_CREATE)
  @ApiOperation({ summary: 'Create a team' })
  create(@CurrentOrg() org: ActiveOrgContext, @Body() dto: CreateTeamDto) {
    return this.teamsService.create(org.organizationId, dto);
  }

  @Patch(':teamId')
  @RequirePermissions(Permission.TEAM_UPDATE)
  @ApiOperation({ summary: 'Update a team' })
  update(
    @CurrentOrg() org: ActiveOrgContext,
    @Param('teamId', new ParseUUIDPipe()) teamId: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teamsService.update(org.organizationId, teamId, dto);
  }

  @Delete(':teamId')
  @RequirePermissions(Permission.TEAM_DELETE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a team' })
  async remove(
    @CurrentOrg() org: ActiveOrgContext,
    @Param('teamId', new ParseUUIDPipe()) teamId: string,
  ): Promise<void> {
    await this.teamsService.remove(org.organizationId, teamId);
  }

  @Post(':teamId/members/:userId')
  @RequirePermissions(Permission.TEAM_MEMBERS_MANAGE)
  @ApiOperation({ summary: 'Add an organization member to a team' })
  addMember(
    @CurrentOrg() org: ActiveOrgContext,
    @Param('teamId', new ParseUUIDPipe()) teamId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.teamsService.addMember(org.organizationId, teamId, userId);
  }

  @Delete(':teamId/members/:userId')
  @RequirePermissions(Permission.TEAM_MEMBERS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a member from a team' })
  async removeMember(
    @CurrentOrg() org: ActiveOrgContext,
    @Param('teamId', new ParseUUIDPipe()) teamId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    await this.teamsService.removeMember(org.organizationId, teamId, userId);
  }
}
