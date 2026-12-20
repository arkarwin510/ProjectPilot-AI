import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AIToolStatus, Permission, Priority, TaskStatus } from '@projectpilot/shared-types';
import { AgileService } from '../../agile/agile.service';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';
import { ActiveOrgContext, AuthenticatedUser } from '../../common/types/request-context';
import { PrismaService } from '../../database/prisma.service';
import { ProjectAccessService } from '../../projects/project-access.service';
import { ProjectsService } from '../../projects/projects.service';
import { ReportsService } from '../../reports/reports.service';
import { TasksService } from '../../tasks/tasks.service';
import { LLMToolSpec } from '../providers/llm-provider.interface';
import { RagService } from '../rag/rag.service';

export interface RegisteredToolMeta {
  spec: LLMToolSpec;
  requiresApproval: boolean;
  permission: Permission;
}

export const AI_TOOL_CATALOG: readonly RegisteredToolMeta[] = [
  {
    requiresApproval: false,
    permission: Permission.PROJECT_READ,
    spec: {
      name: 'get_project_summary',
      description:
        'Fetch live overview, progress %, health, overdue/blocked counts, and milestones for the project.',
      parameters: {
        type: 'object',
        properties: { projectId: { type: 'string', description: 'UUID of the project' } },
        required: ['projectId'],
      },
    },
  },
  {
    requiresApproval: false,
    permission: Permission.TASK_READ,
    spec: {
      name: 'get_overdue_tasks',
      description: 'List real overdue incomplete tasks for the authorized project.',
      parameters: {
        type: 'object',
        properties: { projectId: { type: 'string' } },
        required: ['projectId'],
      },
    },
  },
  {
    requiresApproval: false,
    permission: Permission.WORKLOAD_READ,
    spec: {
      name: 'get_team_workload',
      description: 'Return active member capacity vs allocated remaining task hours.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    requiresApproval: false,
    permission: Permission.REPORT_READ,
    spec: {
      name: 'get_sprint_progress',
      description: 'Return active/planned/completed sprint progress and velocity for the project.',
      parameters: {
        type: 'object',
        properties: { projectId: { type: 'string' } },
        required: ['projectId'],
      },
    },
  },
  {
    requiresApproval: false,
    permission: Permission.REPORT_READ,
    spec: {
      name: 'generate_project_report',
      description: 'Generate a real database-computed Markdown status report for the project.',
      parameters: {
        type: 'object',
        properties: { projectId: { type: 'string' } },
        required: ['projectId'],
      },
    },
  },
  {
    requiresApproval: false,
    permission: Permission.DOCUMENT_READ,
    spec: {
      name: 'search_project_documents',
      description: 'Search indexed project documents via RAG and return excerpts with citations.',
      parameters: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          query: { type: 'string' },
        },
        required: ['projectId', 'query'],
      },
    },
  },
  {
    requiresApproval: true,
    permission: Permission.TASK_CREATE,
    spec: {
      name: 'create_task',
      description:
        'PROPOSE creating a new task (requires explicit user confirmation before writing).',
      parameters: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
          dueDate: { type: 'string' },
          estimatedHours: { type: 'number' },
        },
        required: ['projectId', 'title'],
      },
    },
  },
  {
    requiresApproval: true,
    permission: Permission.TASK_UPDATE,
    spec: {
      name: 'update_task',
      description:
        'PROPOSE updating task status, priority, or due date (requires explicit confirmation).',
      parameters: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          status: {
            type: 'string',
            enum: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED', 'CANCELLED'],
          },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
          dueDate: { type: 'string' },
        },
        required: ['taskId'],
      },
    },
  },
  {
    requiresApproval: true,
    permission: Permission.TASK_ASSIGN,
    spec: {
      name: 'assign_task',
      description:
        'PROPOSE assigning one or more user IDs to a task (requires explicit confirmation).',
      parameters: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          userIds: { type: 'array', items: { type: 'string' } },
        },
        required: ['taskId', 'userIds'],
      },
    },
  },
  {
    requiresApproval: true,
    permission: Permission.MILESTONE_MANAGE,
    spec: {
      name: 'create_milestone',
      description: 'PROPOSE creating a project milestone (requires explicit confirmation).',
      parameters: {
        type: 'object',
        properties: {
          projectId: { type: 'string' },
          title: { type: 'string' },
          dueDate: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['projectId', 'title', 'dueDate'],
      },
    },
  },
] as const;

@Injectable()
export class AiToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
    private readonly agile: AgileService,
    private readonly reports: ReportsService,
    private readonly rag: RagService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  getMeta(toolName: string): RegisteredToolMeta | undefined {
    return AI_TOOL_CATALOG.find((t) => t.spec.name === toolName);
  }

  getToolSpecs(): LLMToolSpec[] {
    return AI_TOOL_CATALOG.map((t) => t.spec);
  }

  async executeReadTool(
    toolName: string,
    args: Record<string, unknown>,
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    conversationId?: string,
    messageId?: string,
  ): Promise<unknown> {
    const meta = this.getMeta(toolName);
    if (!meta || meta.requiresApproval) {
      throw new BadRequestException(`Tool "${toolName}" is not an authorized read tool.`);
    }

    const projectId = typeof args.projectId === 'string' ? args.projectId : undefined;
    if (projectId) {
      await this.access.assertAccess(org, user.id, projectId, [meta.permission]);
    } else if (!org.permissions.includes(meta.permission)) {
      throw new BadRequestException(`Missing permission ${meta.permission} for ${toolName}`);
    }

    let result: unknown;
    switch (toolName) {
      case 'get_project_summary':
        result = await this.projects.getById(org, user, this.reqStr(args, 'projectId'));
        break;
      case 'get_overdue_tasks': {
        const res = await this.tasks.listProjectTasks(org, user, this.reqStr(args, 'projectId'), {
          page: 1,
          limit: 50,
          sortOrder: 'asc' as any,
          overdue: true,
        });
        result = res.data;
        break;
      }
      case 'get_team_workload':
        result = await this.agile.getWorkload(org, user);
        break;
      case 'get_sprint_progress': {
        const pid = this.reqStr(args, 'projectId');
        const [sprints, velocity] = await Promise.all([
          this.agile.listSprints(org, user, pid),
          this.agile.getVelocity(org, user, pid),
        ]);
        result = { sprints, velocity };
        break;
      }
      case 'generate_project_report': {
        const exported = await this.reports.exportProjectReport(
          org,
          user,
          this.reqStr(args, 'projectId'),
          'markdown',
        );
        result = { filename: exported.filename, markdown: exported.content };
        break;
      }
      case 'search_project_documents':
        result = await this.rag.searchProjectDocuments(
          org,
          user,
          this.reqStr(args, 'projectId'),
          this.reqStr(args, 'query'),
        );
        break;
      default:
        throw new BadRequestException(`Unknown tool: ${toolName}`);
    }

    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.aIToolExecution.create({
        data: {
          organizationId: org.organizationId,
          projectId: projectId ?? null,
          conversationId: conversationId ?? null,
          messageId: messageId ?? null,
          requestedById: user.id,
          toolName,
          requiresApproval: false,
          status: AIToolStatus.EXECUTED,
          validatedInputJson: args as Prisma.InputJsonValue,
          resultSummaryJson: { ok: true } as Prisma.InputJsonValue,
          idempotencyKey: `read_${randomUUID()}`,
          executedAt: new Date(),
        },
      }),
    );

    return result;
  }

  async queueWriteToolForApproval(
    toolName: string,
    args: Record<string, unknown>,
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string | null,
    conversationId?: string,
    messageId?: string,
    idempotencyKey?: string,
  ) {
    const meta = this.getMeta(toolName);
    if (!meta || !meta.requiresApproval) {
      throw new BadRequestException(`Tool "${toolName}" is not a valid write tool.`);
    }

    const idemKey = idempotencyKey ?? `act_${randomUUID()}`;
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.aIToolExecution.findFirst({
        where: { organizationId: org.organizationId, idempotencyKey: idemKey },
      });
      if (existing) return existing;

      return tx.aIToolExecution.create({
        data: {
          organizationId: org.organizationId,
          projectId: (typeof args.projectId === 'string' ? args.projectId : projectId) ?? null,
          conversationId: conversationId ?? null,
          messageId: messageId ?? null,
          requestedById: user.id,
          toolName,
          requiresApproval: true,
          status: AIToolStatus.PENDING_APPROVAL,
          validatedInputJson: args as Prisma.InputJsonValue,
          idempotencyKey: idemKey,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    });
  }

  async approveExecution(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    executionId: string,
    headerIdempotencyKey?: string,
  ) {
    const execution = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const found = await tx.aIToolExecution.findFirst({
          where: { id: executionId, organizationId: org.organizationId },
        });
        if (!found) throw new NotFoundException('AI action request not found.');
        return found;
      },
    );

    if (execution.status === AIToolStatus.EXECUTED) {
      // Idempotent replay returns already-executed result without re-running mutation!
      return execution;
    }
    if (execution.status !== AIToolStatus.PENDING_APPROVAL) {
      throw new ConflictException(`Action cannot be approved from status "${execution.status}".`);
    }
    if (execution.expiresAt && execution.expiresAt <= new Date()) {
      throw new BadRequestException('This approval request has expired.');
    }

    const meta = this.getMeta(execution.toolName);
    if (!meta) throw new BadRequestException(`Unknown tool "${execution.toolName}".`);

    // Re-verify caller holds BOTH ai:action:approve AND underlying tool permission
    if (!org.permissions.includes(Permission.AI_ACTION_APPROVE)) {
      throw new ConflictException('Missing ai:action:approve permission.');
    }
    if (execution.projectId) {
      await this.access.assertAccess(org, user.id, execution.projectId, [meta.permission]);
    }

    // Atomic claim prevents double-execution race conditions
    const claimed = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) =>
        tx.aIToolExecution.updateMany({
          where: {
            id: executionId,
            organizationId: org.organizationId,
            status: AIToolStatus.PENDING_APPROVAL,
          },
          data: {
            status: AIToolStatus.APPROVED,
            approvedById: user.id,
          },
        }),
    );
    if (claimed.count === 0) {
      const reloaded = await this.prisma.runInContext(
        { organizationId: org.organizationId },
        async (tx) => tx.aIToolExecution.findUniqueOrThrow({ where: { id: executionId } }),
      );
      return reloaded;
    }

    const args = (execution.validatedInputJson ?? {}) as Record<string, unknown>;
    try {
      let result: unknown;
      switch (execution.toolName) {
        case 'create_task':
          result = await this.tasks.create(org, user, this.reqStr(args, 'projectId'), {
            title: this.reqStr(args, 'title'),
            description: typeof args.description === 'string' ? args.description : undefined,
            priority: (args.priority as Priority) ?? Priority.MEDIUM,
            dueDate: typeof args.dueDate === 'string' ? args.dueDate : undefined,
            estimatedHours:
              typeof args.estimatedHours === 'number' ? args.estimatedHours : undefined,
          });
          break;
        case 'update_task':
          result = await this.tasks.update(org, user, this.reqStr(args, 'taskId'), {
            status: args.status as TaskStatus | undefined,
            priority: args.priority as Priority | undefined,
            dueDate: typeof args.dueDate === 'string' ? args.dueDate : undefined,
          });
          break;
        case 'assign_task':
          result = await this.tasks.setAssignees(
            org,
            user,
            this.reqStr(args, 'taskId'),
            Array.isArray(args.userIds) ? args.userIds.map(String) : [],
          );
          break;
        case 'create_milestone':
          result = await this.projects.createMilestone(org, user, this.reqStr(args, 'projectId'), {
            title: this.reqStr(args, 'title'),
            dueDate: this.reqStr(args, 'dueDate'),
            description: typeof args.description === 'string' ? args.description : undefined,
          });
          break;
        default:
          throw new BadRequestException(`Unsupported write tool: ${execution.toolName}`);
      }

      const finalRecord = await this.prisma.runInContext(
        { organizationId: org.organizationId },
        async (tx) => {
          const updated = await tx.aIToolExecution.update({
            where: { id: executionId },
            data: {
              status: AIToolStatus.EXECUTED,
              resultSummaryJson: result as Prisma.InputJsonValue,
              executedAt: new Date(),
            },
          });
          await this.auditLogs.record(
            {
              organizationId: org.organizationId,
              actorId: user.id,
              action: `ai.tool.executed.${execution.toolName}`,
              targetType: 'ai_tool_execution',
              targetId: executionId,
              changes: {
                idempotencyKey: headerIdempotencyKey ?? execution.idempotencyKey,
                requestedById: execution.requestedById,
              },
            },
            tx,
          );
          return updated;
        },
      );
      return finalRecord;
    } catch (err) {
      return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
        tx.aIToolExecution.update({
          where: { id: executionId },
          data: {
            status: AIToolStatus.FAILED,
            errorMessage: err instanceof Error ? err.message : String(err),
          },
        }),
      );
    }
  }

  async rejectExecution(org: ActiveOrgContext, user: AuthenticatedUser, executionId: string) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const updated = await tx.aIToolExecution.updateMany({
        where: {
          id: executionId,
          organizationId: org.organizationId,
          status: AIToolStatus.PENDING_APPROVAL,
        },
        data: { status: AIToolStatus.REJECTED, approvedById: user.id },
      });
      if (updated.count === 0) {
        throw new NotFoundException('Pending action not found or already resolved.');
      }
      return tx.aIToolExecution.findUniqueOrThrow({ where: { id: executionId } });
    });
  }

  private reqStr(args: Record<string, unknown>, key: string): string {
    const val = args[key];
    if (typeof val !== 'string' || !val.trim()) {
      throw new BadRequestException(`Missing required tool argument: "${key}"`);
    }
    return val.trim();
  }
}
