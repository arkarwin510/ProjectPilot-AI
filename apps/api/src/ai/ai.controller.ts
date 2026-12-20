import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { Permission } from '@projectpilot/shared-types';
import {
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
} from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { AiService } from './ai.service';
import { RagService } from './rag/rag.service';
import { AiToolsService } from './tools/ai-tools.service';

class GeneratePlanDto {
  @IsString() @MinLength(2) @MaxLength(160) projectName!: string;
  @IsString() @MinLength(10) @MaxLength(4000) description!: string;
  @IsString() @MinLength(5) @MaxLength(2000) objectives!: string;
  @IsOptional() @IsString() @MaxLength(500) techStack?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) timelineWeeks?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) teamSize?: number;
}

class GenerateTasksDto {
  @IsString() @MinLength(10) @MaxLength(6000) requirements!: string;
}

class CreateConversationDto {
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsString() @MaxLength(200) title?: string;
}

class SendMessageDto {
  @IsString() @MinLength(1) @MaxLength(4000) content!: string;
}

class UpdateDraftDto {
  @IsObject() plan!: Record<string, unknown>;
}

@ApiTags('AI Project Manager & RAG')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly tools: AiToolsService,
    private readonly rag: RagService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Report configured live AI providers (honest status)' })
  status() {
    return this.aiService.getProviderStatus();
  }

  @Post('plans/generate')
  @RequirePermissions(Permission.AI_PLAN_GENERATE)
  generatePlan(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GeneratePlanDto,
  ) {
    return this.aiService.generateProjectPlan(org, user, dto);
  }

  @Get('plans')
  @RequirePermissions(Permission.AI_PLAN_GENERATE)
  listPlans(@CurrentOrg() org: ActiveOrgContext) {
    return this.aiService.listPlanDrafts(org);
  }

  @Patch('plans/:draftId')
  @RequirePermissions(Permission.AI_PLAN_GENERATE)
  updatePlan(
    @CurrentOrg() org: ActiveOrgContext,
    @Param('draftId', new ParseUUIDPipe()) draftId: string,
    @Body() dto: UpdateDraftDto,
  ) {
    return this.aiService.updatePlanDraft(org, draftId, dto.plan);
  }

  @Post('plans/:draftId/approve')
  @RequirePermissions(Permission.AI_PLAN_APPROVE)
  approvePlan(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('draftId', new ParseUUIDPipe()) draftId: string,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    return this.aiService.approvePlanDraft(org, user, draftId, idempotencyKey);
  }

  @Post('projects/:projectId/tasks/generate')
  generateTasks(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Body() dto: GenerateTasksDto,
  ) {
    return this.aiService.generateTasks(org, user, projectId, dto.requirements);
  }

  @Post('projects/:projectId/risks/analyze')
  analyzeRisks(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.aiService.analyzeProjectRisks(org, user, projectId);
  }

  @Get('conversations')
  @RequirePermissions(Permission.AI_ASSISTANT_QUERY)
  listConversations(@CurrentOrg() org: ActiveOrgContext, @CurrentUser() user: AuthenticatedUser) {
    return this.aiService.listConversations(org, user);
  }

  @Post('conversations')
  @RequirePermissions(Permission.AI_ASSISTANT_QUERY)
  createConversation(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.aiService.createConversation(org, user, dto.projectId, dto.title);
  }

  @Get('conversations/:id')
  @RequirePermissions(Permission.AI_ASSISTANT_QUERY)
  getConversation(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.aiService.getConversation(org, user, id);
  }

  @Post('conversations/:id/messages')
  @RequirePermissions(Permission.AI_ASSISTANT_QUERY)
  sendMessage(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.aiService.sendMessage(org, user, id, dto.content);
  }

  @Post('actions/:executionId/approve')
  approveAction(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('executionId', new ParseUUIDPipe()) executionId: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.tools.approveExecution(org, user, executionId, idempotencyKey);
  }

  @Post('actions/:executionId/reject')
  @RequirePermissions(Permission.AI_ACTION_APPROVE)
  rejectAction(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('executionId', new ParseUUIDPipe()) executionId: string,
  ) {
    return this.tools.rejectExecution(org, user, executionId);
  }

  @Post('documents/:documentId/index')
  indexDocument(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('documentId', new ParseUUIDPipe()) documentId: string,
  ) {
    return this.rag.indexDocument(org, user, documentId);
  }

  @Get('logs')
  @RequirePermissions(Permission.AI_LOGS_READ)
  listLogs(@CurrentOrg() org: ActiveOrgContext) {
    return this.aiService.listLogs(org);
  }
}
