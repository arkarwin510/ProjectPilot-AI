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
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Permission } from '@projectpilot/shared-types';
import {
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import {
  CreateActionItemDto,
  CreateCommentDto,
  CreateDecisionDto,
  CreateDependencyDto,
  CreateDiscussionDto,
  CreateLabelDto,
  CreateMeetingNoteDto,
  CreateTaskDto,
  MoveTaskDto,
  QueryTasksDto,
  SetAssigneesDto,
  SetLabelsDto,
  UpdateTaskDto,
} from './dto/tasks.dto';
import { TasksService } from './tasks.service';

class ReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  bodyMd!: string;
}

@ApiTags('Tasks, Dependencies & Collaboration')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get('tasks/my')
  @ApiOperation({ summary: 'Cross-project tasks assigned to the current user' })
  listMy(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryTasksDto,
  ) {
    return this.tasksService.listMyTasks(org, user, query);
  }

  @Get('projects/:projectId/tasks')
  @ApiOperation({ summary: 'List tasks for a project with filtering and pagination' })
  listProjectTasks(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query() query: QueryTasksDto,
  ) {
    return this.tasksService.listProjectTasks(org, user, projectId, query);
  }

  @Post('projects/:projectId/tasks')
  @ApiOperation({ summary: 'Create a task or subtask in a project' })
  create(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(org, user, projectId, dto);
  }

  @Get('tasks/:taskId')
  @ApiOperation({ summary: 'Get task details, subtasks, dependencies, comments, and history' })
  getById(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.tasksService.getById(org, user, taskId);
  }

  @Patch('tasks/:taskId')
  @ApiOperation({ summary: 'Update task fields with optional optimistic version locking' })
  update(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(org, user, taskId, dto);
  }

  @Post('tasks/:taskId/move')
  @ApiOperation({ summary: 'Move task status and Kanban column position' })
  move(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: MoveTaskDto,
  ) {
    return this.tasksService.move(org, user, taskId, dto);
  }

  @Put('tasks/:taskId/assignees')
  @ApiOperation({ summary: 'Replace task assignees' })
  setAssignees(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: SetAssigneesDto,
  ) {
    return this.tasksService.setAssignees(org, user, taskId, dto.userIds);
  }

  @Put('tasks/:taskId/labels')
  @ApiOperation({ summary: 'Replace task labels' })
  setLabels(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: SetLabelsDto,
  ) {
    return this.tasksService.setLabels(org, user, taskId, dto.labelIds);
  }

  @Delete('tasks/:taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a task' })
  async remove(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ): Promise<void> {
    await this.tasksService.remove(org, user, taskId);
  }

  @Get('labels')
  @RequirePermissions(Permission.ORG_MEMBERS_READ)
  listLabels(@CurrentOrg() org: ActiveOrgContext) {
    return this.tasksService.listLabels(org.organizationId);
  }

  @Post('labels')
  @RequirePermissions(Permission.TEAM_CREATE)
  createLabel(@CurrentOrg() org: ActiveOrgContext, @Body() dto: CreateLabelDto) {
    return this.tasksService.createLabel(org.organizationId, dto);
  }

  @Post('projects/:projectId/dependencies')
  @ApiOperation({ summary: 'Create task dependency (rejects circular blocking chains)' })
  addDependency(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateDependencyDto,
  ) {
    return this.tasksService.addDependency(org, user, projectId, dto);
  }

  @Delete('dependencies/:dependencyId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeDependency(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('dependencyId', new ParseUUIDPipe()) dependencyId: string,
  ): Promise<void> {
    await this.tasksService.removeDependency(org, user, dependencyId);
  }

  @Post('tasks/:taskId/comments')
  @ApiOperation({ summary: 'Add a task comment (supports @email mentions)' })
  addComment(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.tasksService.addComment(org, user, taskId, dto);
  }

  @Get('projects/:projectId/discussions')
  listDiscussions(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.tasksService.listDiscussions(org, user, projectId);
  }

  @Post('projects/:projectId/discussions')
  createDiscussion(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateDiscussionDto,
  ) {
    return this.tasksService.createDiscussion(org, user, projectId, dto);
  }

  @Post('discussions/:discussionId/posts')
  replyDiscussion(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('discussionId', new ParseUUIDPipe()) discussionId: string,
    @Body() dto: ReplyDto,
  ) {
    return this.tasksService.replyDiscussion(org, user, discussionId, dto.bodyMd);
  }

  @Get('projects/:projectId/meeting-notes')
  listMeetingNotes(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.tasksService.listMeetingNotes(org, user, projectId);
  }

  @Post('projects/:projectId/meeting-notes')
  createMeetingNote(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateMeetingNoteDto,
  ) {
    return this.tasksService.createMeetingNote(org, user, projectId, dto);
  }

  @Post('meeting-notes/:noteId/decisions')
  addDecision(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('noteId', new ParseUUIDPipe()) noteId: string,
    @Body() dto: CreateDecisionDto,
  ) {
    return this.tasksService.addDecision(org, user, noteId, dto);
  }

  @Post('meeting-notes/:noteId/action-items')
  addActionItem(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('noteId', new ParseUUIDPipe()) noteId: string,
    @Body() dto: CreateActionItemDto,
  ) {
    return this.tasksService.addActionItem(org, user, noteId, dto);
  }

  @Post('action-items/:actionItemId/promote-task')
  @ApiOperation({ summary: 'Promote a meeting action item into a tracked task' })
  promoteActionItem(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('actionItemId', new ParseUUIDPipe()) actionItemId: string,
  ) {
    return this.tasksService.promoteActionItemToTask(org, user, actionItemId);
  }
}
