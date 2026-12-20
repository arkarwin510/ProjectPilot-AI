import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
  AgileService,
  CompleteSprintDto,
  CreateEpicDto,
  CreateSprintDto,
  CreateStoryDto,
  SetSprintTasksDto,
  UpdateSprintDto,
} from './agile.service';

@ApiTags('Agile, Sprints, Roadmap & Timeline')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class AgileController {
  constructor(private readonly agileService: AgileService) {}

  @Get('projects/:projectId/epics')
  listEpics(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.agileService.listEpics(org, user, projectId);
  }

  @Post('projects/:projectId/epics')
  createEpic(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateEpicDto,
  ) {
    return this.agileService.createEpic(org, user, projectId, dto);
  }

  @Get('projects/:projectId/stories')
  listStories(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.agileService.listStories(org, user, projectId);
  }

  @Post('projects/:projectId/stories')
  createStory(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateStoryDto,
  ) {
    return this.agileService.createStory(org, user, projectId, dto);
  }

  @Get('sprints/active')
  @ApiOperation({ summary: 'List active and planned sprints across authorized projects' })
  listActiveSprints(@CurrentOrg() org: ActiveOrgContext, @CurrentUser() user: AuthenticatedUser) {
    return this.agileService.listActiveSprintsAcrossOrg(org, user);
  }

  @Get('projects/:projectId/sprints')
  listSprints(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.agileService.listSprints(org, user, projectId);
  }

  @Post('projects/:projectId/sprints')
  createSprint(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateSprintDto,
  ) {
    return this.agileService.createSprint(org, user, projectId, dto);
  }

  @Patch('sprints/:sprintId')
  updateSprint(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: UpdateSprintDto,
  ) {
    return this.agileService.updateSprint(org, user, sprintId, dto);
  }

  @Put('sprints/:sprintId/tasks')
  setSprintTasks(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: SetSprintTasksDto,
  ) {
    return this.agileService.setSprintTasks(org, user, sprintId, dto.taskIds);
  }

  @Post('sprints/:sprintId/start')
  startSprint(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
  ) {
    return this.agileService.startSprint(org, user, sprintId);
  }

  @Post('sprints/:sprintId/complete')
  completeSprint(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('sprintId', new ParseUUIDPipe()) sprintId: string,
    @Body() dto: CompleteSprintDto,
  ) {
    return this.agileService.completeSprint(org, user, sprintId, dto);
  }

  @Get('projects/:projectId/velocity')
  getVelocity(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.agileService.getVelocity(org, user, projectId);
  }

  @Get('projects/:projectId/timeline')
  getTimeline(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.agileService.getTimeline(org, user, projectId);
  }

  @Get('roadmap')
  getRoadmap(@CurrentOrg() org: ActiveOrgContext, @CurrentUser() user: AuthenticatedUser) {
    return this.agileService.getPortfolioRoadmap(org, user);
  }

  @Get('reports/workload')
  @RequirePermissions(Permission.WORKLOAD_READ)
  getWorkload(@CurrentOrg() org: ActiveOrgContext, @CurrentUser() user: AuthenticatedUser) {
    return this.agileService.getWorkload(org, user);
  }
}
