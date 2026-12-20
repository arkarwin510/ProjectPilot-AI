import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentOrg, CurrentUser } from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import {
  BudgetsService,
  CreateBudgetLineItemDto,
  CreateTimeEntryDto,
  UpsertBudgetDto,
} from './budgets.service';

@ApiTags('Budgets & Time Tracking')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller()
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get('projects/:projectId/budget')
  @ApiOperation({ summary: 'Get project budget vs actual labor and non-labor cost breakdown' })
  getBudget(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.budgetsService.getProjectBudgetSummary(org, user, projectId);
  }

  @Put('projects/:projectId/budget')
  upsertBudget(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: UpsertBudgetDto,
  ) {
    return this.budgetsService.upsertBudget(org, user, projectId, dto);
  }

  @Post('projects/:projectId/budget/items')
  addLineItem(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: CreateBudgetLineItemDto,
  ) {
    return this.budgetsService.addLineItem(org, user, projectId, dto);
  }

  @Get('tasks/:taskId/time-entries')
  listTimeEntries(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
  ) {
    return this.budgetsService.listTaskTimeEntries(org, user, taskId);
  }

  @Post('tasks/:taskId/time-entries')
  logTime(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', new ParseUUIDPipe()) taskId: string,
    @Body() dto: CreateTimeEntryDto,
  ) {
    return this.budgetsService.logTime(org, user, taskId, dto);
  }
}
