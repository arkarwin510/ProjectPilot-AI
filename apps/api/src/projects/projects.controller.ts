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
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@projectpilot/shared-types';
import {
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import {
  AddProjectMemberDto,
  CreateDeliverableDto,
  CreateMilestoneDto,
  CreateProjectDto,
  QueryProjectsDto,
  TransitionProjectDto,
  UpdateDeliverableDto,
  UpdateMilestoneDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('Projects & Milestones')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get('projects')
  @RequirePermissions(Permission.PROJECT_READ)
  @ApiOperation({ summary: 'List authorized projects with live health indicators' })
  list(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryProjectsDto,
  ) {
    return this.projectsService.list(org, user, query);
  }

  @Post('projects')
  @RequirePermissions(Permission.PROJECT_CREATE)
  @ApiOperation({ summary: 'Create a project' })
  create(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(org, user, dto);
  }

  @Get('projects/:projectId')
  @ApiOperation({ summary: 'Get project overview, members, milestones, deliverables, and health' })
  getById(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.projectsService.getById(org, user, projectId);
  }

  @Patch('projects/:projectId')
  @ApiOperation({ summary: 'Update project metadata' })
  update(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(org, user, projectId, dto);
  }

  @Post('projects/:projectId/transition')
  @ApiOperation({ summary: 'Transition project lifecycle status' })
  transition(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: TransitionProjectDto,
  ) {
    return this.projectsService.transitionStatus(org, user, projectId, dto.status);
  }

  @Post('projects/:projectId/members')
  @ApiOperation({ summary: 'Add or update a project member with role override' })
  addMember(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: AddProjectMemberDto,
  ) {
    return this.projectsService.addMember(org, user, projectId, dto);
  }

  @Delete('projects/:projectId/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a member from a project' })
  async removeMember(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ): Promise<void> {
    await this.projectsService.removeMember(org, user, projectId, userId);
  }

  @Post('projects/:projectId/teams/:teamId')
  @ApiOperation({ summary: 'Assign a team to a project' })
  assignTeam(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Param('teamId', new ParseUUIDPipe()) teamId: string,
  ) {
    return this.projectsService.assignTeam(org, user, projectId, teamId);
  }

  @Get('projects/:projectId/activity')
  @ApiOperation({ summary: 'Get project activity history feed' })
  activity(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.projectsService.getActivity(org, user, projectId);
  }

  @Post('projects/:projectId/milestones')
  @ApiOperation({ summary: 'Create a milestone' })
  createMilestone(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.projectsService.createMilestone(org, user, projectId, dto);
  }

  @Patch('milestones/:milestoneId')
  @ApiOperation({ summary: 'Update a milestone' })
  updateMilestone(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('milestoneId', new ParseUUIDPipe()) milestoneId: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.projectsService.updateMilestone(org, user, milestoneId, dto);
  }

  @Delete('milestones/:milestoneId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a milestone' })
  async deleteMilestone(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('milestoneId', new ParseUUIDPipe()) milestoneId: string,
  ): Promise<void> {
    await this.projectsService.deleteMilestone(org, user, milestoneId);
  }

  @Post('projects/:projectId/deliverables')
  @ApiOperation({ summary: 'Create a deliverable' })
  createDeliverable(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateDeliverableDto,
  ) {
    return this.projectsService.createDeliverable(org, user, projectId, dto);
  }

  @Patch('deliverables/:deliverableId')
  @ApiOperation({ summary: 'Update a deliverable' })
  updateDeliverable(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('deliverableId', new ParseUUIDPipe()) deliverableId: string,
    @Body() dto: UpdateDeliverableDto,
  ) {
    return this.projectsService.updateDeliverable(org, user, deliverableId, dto);
  }
}
