import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DependencyType,
  MemberStatus,
  Permission,
  Priority,
  ProjectStatus,
  TaskStatus,
} from '@projectpilot/shared-types';
import { buildPaginationMeta } from '../common/dto/pagination.dto';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectAccessService } from '../projects/project-access.service';
import { findDependencyCycle } from './dependency-graph';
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
  UpdateTaskDto,
} from './dto/tasks.dto';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  async listMyTasks(org: ActiveOrgContext, user: AuthenticatedUser, query: QueryTasksDto) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const skip = (query.page - 1) * query.limit;

    const where: Prisma.TaskWhereInput = {
      organizationId: org.organizationId,
      deletedAt: null,
      assignees: { some: { userId: user.id } },
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.overdue
        ? { dueDate: { lt: today }, status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { taskKey: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) =>
        Promise.all([
          tx.task.findMany({
            where,
            skip,
            take: query.limit,
            orderBy: [{ dueDate: 'asc' }, { priority: 'desc' }],
            include: this.taskListInclude(),
          }),
          tx.task.count({ where }),
        ]),
    );

    return {
      data: rows.map((r) => this.serializeTask(r)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async listProjectTasks(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    query: QueryTasksDto,
  ) {
    const access = await this.access.assertAccess(org, user.id, projectId, [Permission.TASK_READ]);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const skip = (query.page - 1) * query.limit;

    const where: Prisma.TaskWhereInput = {
      organizationId: org.organizationId,
      projectId,
      deletedAt: null,
      ...(access.isViewer ? { isInternal: false } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.milestoneId ? { milestoneId: query.milestoneId } : {}),
      ...(query.assigneeId ? { assignees: { some: { userId: query.assigneeId } } } : {}),
      ...(query.overdue
        ? { dueDate: { lt: today }, status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { taskKey: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) =>
        Promise.all([
          tx.task.findMany({
            where,
            skip,
            take: query.limit,
            orderBy: [{ position: 'asc' }, { createdAt: 'desc' }],
            include: this.taskListInclude(),
          }),
          tx.task.count({ where }),
        ]),
    );

    return {
      data: rows.map((r) => this.serializeTask(r)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async create(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateTaskDto,
  ) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.TASK_CREATE,
    ]);
    if (access.projectStatus === ProjectStatus.ARCHIVED) {
      throw new BadRequestException('Cannot create tasks in an archived project.');
    }

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      if (dto.parentTaskId) {
        const parent = await tx.task.findFirst({
          where: {
            id: dto.parentTaskId,
            projectId,
            organizationId: org.organizationId,
            deletedAt: null,
          },
        });
        if (!parent) throw new BadRequestException('Parent task not found in this project.');
        if (parent.parentTaskId) {
          throw new BadRequestException('Subtasks are limited to depth 2.');
        }
      }

      const updatedProject = await tx.project.update({
        where: { id: projectId },
        data: { taskSeqCounter: { increment: 1 } },
        select: { key: true, taskSeqCounter: true },
      });

      const taskKey = `${updatedProject.key}-${updatedProject.taskSeqCounter}`;
      const posCount = await tx.task.count({
        where: { projectId, status: dto.status ?? TaskStatus.TODO, deletedAt: null },
      });

      const task = await tx.task.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          parentTaskId: dto.parentTaskId ?? null,
          userStoryId: dto.userStoryId ?? null,
          milestoneId: dto.milestoneId ?? null,
          taskKey,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          acceptanceCriteria: dto.acceptanceCriteria?.trim() || null,
          type: dto.type,
          status: dto.status ?? TaskStatus.TODO,
          priority: dto.priority ?? Priority.MEDIUM,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          estimatedHours: dto.estimatedHours ?? 0,
          storyPoints: dto.storyPoints ?? null,
          position: posCount,
          isInternal: dto.isInternal ?? false,
          createdById: user.id,
        },
      });

      if (dto.assigneeIds && dto.assigneeIds.length > 0) {
        for (const uid of dto.assigneeIds) {
          const validMember = await tx.organizationMember.findFirst({
            where: { organizationId: org.organizationId, userId: uid, status: MemberStatus.ACTIVE },
          });
          if (!validMember) {
            throw new BadRequestException(`Assignee ${uid} is not an active organization member.`);
          }
          await tx.taskAssignee.create({
            data: {
              organizationId: org.organizationId,
              taskId: task.id,
              userId: uid,
              assignedById: user.id,
            },
          });
          if (uid !== user.id) {
            await this.notifications.notify(
              {
                organizationId: org.organizationId,
                userId: uid,
                type: 'TASK_ASSIGNED',
                title: `Assigned to ${taskKey}`,
                body: `${user.fullName} assigned you "${task.title}".`,
                entityType: 'task',
                entityId: task.id,
              },
              tx,
            );
          }
        }
      }

      if (dto.labelIds && dto.labelIds.length > 0) {
        for (const lid of dto.labelIds) {
          await tx.taskLabel.create({
            data: { organizationId: org.organizationId, taskId: task.id, labelId: lid },
          });
        }
      }

      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId,
          actorId: user.id,
          entityType: 'task',
          entityId: task.id,
          action: 'task.created',
          metadata: { taskKey, title: task.title },
        },
        tx,
      );

      const full = await tx.task.findUniqueOrThrow({
        where: { id: task.id },
        include: this.taskListInclude(),
      });
      return this.serializeTask(full);
    });
  }

  async getById(org: ActiveOrgContext, user: AuthenticatedUser, taskId: string) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
        include: {
          ...this.taskListInclude(),
          subtasks: {
            where: { deletedAt: null },
            include: { assignees: { include: { user: { select: { id: true, fullName: true } } } } },
            orderBy: { createdAt: 'asc' },
          },
          outgoingDeps: {
            include: {
              targetTask: { select: { id: true, taskKey: true, title: true, status: true } },
            },
          },
          incomingDeps: {
            include: {
              sourceTask: { select: { id: true, taskKey: true, title: true, status: true } },
            },
          },
          comments: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'asc' },
            include: { author: { select: { id: true, fullName: true, email: true } } },
          },
        },
      });
      if (!task) throw new NotFoundException('Task not found.');

      const access = await this.access.assertAccess(
        org,
        user.id,
        task.projectId,
        [Permission.TASK_READ],
        tx,
      );
      if (access.isViewer && task.isInternal) {
        throw new NotFoundException('Task not found.');
      }

      const activity = await tx.activityLog.findMany({
        where: { organizationId: org.organizationId, entityType: 'task', entityId: task.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: { actor: { select: { id: true, fullName: true } } },
      });

      return {
        ...this.serializeTask(task),
        description: task.description,
        acceptanceCriteria: task.acceptanceCriteria,
        parentTaskId: task.parentTaskId,
        milestoneId: task.milestoneId,
        userStoryId: task.userStoryId,
        subtasks: task.subtasks.map((st) => ({
          id: st.id,
          taskKey: st.taskKey,
          title: st.title,
          status: st.status,
          priority: st.priority,
          assignees: st.assignees.map((a) => a.user),
        })),
        outgoingDependencies: task.outgoingDeps.map((d) => ({
          id: d.id,
          type: d.type,
          lagDays: d.lagDays,
          task: d.targetTask,
        })),
        incomingDependencies: task.incomingDeps.map((d) => ({
          id: d.id,
          type: d.type,
          lagDays: d.lagDays,
          task: d.sourceTask,
        })),
        comments: task.comments
          .filter((c) => !(access.isViewer && c.isInternal))
          .map((c) => ({
            id: c.id,
            bodyMd: c.bodyMd,
            isInternal: c.isInternal,
            parentCommentId: c.parentCommentId,
            author: c.author,
            createdAt: c.createdAt.toISOString(),
            editedAt: c.editedAt?.toISOString() ?? null,
          })),
        activity: activity.map((a) => ({
          id: a.id,
          action: a.action,
          metadata: a.metadataJson,
          actor: a.actor,
          createdAt: a.createdAt.toISOString(),
        })),
      };
    });
  }

  async update(org: ActiveOrgContext, user: AuthenticatedUser, taskId: string, dto: UpdateTaskDto) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
        include: { assignees: true },
      });
      if (!existing) throw new NotFoundException('Task not found.');

      const access = await this.access.assertAccess(
        org,
        user.id,
        existing.projectId,
        [Permission.TASK_UPDATE],
        tx,
      );
      if (access.projectStatus === ProjectStatus.ARCHIVED) {
        throw new BadRequestException('Cannot edit tasks in an archived project.');
      }

      if (dto.priority !== undefined && dto.priority !== existing.priority) {
        if (
          !access.permissions.includes(Permission.TASK_PRIORITY_UPDATE) &&
          access.effectiveRole !== 'DEVELOPER'
        ) {
          throw new ForbiddenException('Missing permission to change task priority.');
        }
      }

      if (dto.version !== undefined && dto.version !== existing.version) {
        throw new ConflictException('Task was modified by another user. Refresh and try again.');
      }

      const nextStatus = dto.status ?? (existing.status as TaskStatus);
      const completedAt =
        nextStatus === TaskStatus.DONE
          ? (existing.completedAt ?? new Date())
          : dto.status !== undefined
            ? null
            : existing.completedAt;

      await tx.task.update({
        where: { id: taskId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.acceptanceCriteria !== undefined
            ? { acceptanceCriteria: dto.acceptanceCriteria.trim() || null }
            : {}),
          ...(dto.type !== undefined ? { type: dto.type } : {}),
          ...(dto.status !== undefined ? { status: dto.status, completedAt } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.startDate !== undefined
            ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
            : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          ...(dto.estimatedHours !== undefined ? { estimatedHours: dto.estimatedHours } : {}),
          ...(dto.actualHours !== undefined ? { actualHours: dto.actualHours } : {}),
          ...(dto.storyPoints !== undefined ? { storyPoints: dto.storyPoints } : {}),
          ...(dto.milestoneId !== undefined ? { milestoneId: dto.milestoneId } : {}),
          ...(dto.userStoryId !== undefined ? { userStoryId: dto.userStoryId } : {}),
          ...(dto.isInternal !== undefined ? { isInternal: dto.isInternal } : {}),
          version: { increment: 1 },
        },
      });

      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId: existing.projectId,
          actorId: user.id,
          entityType: 'task',
          entityId: existing.id,
          action: 'task.updated',
          metadata: {
            taskKey: existing.taskKey,
            fields: Object.keys(dto),
            ...(dto.status ? { fromStatus: existing.status, toStatus: dto.status } : {}),
          },
        },
        tx,
      );

      const full = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: this.taskListInclude(),
      });
      return this.serializeTask(full);
    });
  }

  async move(org: ActiveOrgContext, user: AuthenticatedUser, taskId: string, dto: MoveTaskDto) {
    return this.update(org, user, taskId, { status: dto.status }).then(async (updated) => {
      await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
        await tx.task.update({ where: { id: taskId }, data: { position: dto.position } });
      });
      return { ...updated, position: dto.position };
    });
  }

  async setAssignees(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    taskId: string,
    userIds: string[],
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      await this.access.assertAccess(org, user.id, task.projectId, [Permission.TASK_ASSIGN], tx);

      for (const uid of userIds) {
        const active = await tx.organizationMember.findFirst({
          where: { organizationId: org.organizationId, userId: uid, status: MemberStatus.ACTIVE },
        });
        if (!active) throw new BadRequestException(`User ${uid} is not an active org member.`);
      }

      await tx.taskAssignee.deleteMany({ where: { taskId, organizationId: org.organizationId } });
      for (const uid of userIds) {
        await tx.taskAssignee.create({
          data: { organizationId: org.organizationId, taskId, userId: uid, assignedById: user.id },
        });
        if (uid !== user.id) {
          await this.notifications.notify(
            {
              organizationId: org.organizationId,
              userId: uid,
              type: 'TASK_ASSIGNED',
              title: `Assigned to ${task.taskKey}`,
              body: `${user.fullName} assigned you "${task.title}".`,
              entityType: 'task',
              entityId: task.id,
            },
            tx,
          );
        }
      }

      const full = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: this.taskListInclude(),
      });
      return this.serializeTask(full);
    });
  }

  async setLabels(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    taskId: string,
    labelIds: string[],
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      await this.access.assertAccess(org, user.id, task.projectId, [Permission.TASK_UPDATE], tx);

      await tx.taskLabel.deleteMany({ where: { taskId, organizationId: org.organizationId } });
      for (const lid of labelIds) {
        await tx.taskLabel.create({
          data: { organizationId: org.organizationId, taskId, labelId: lid },
        });
      }
      const full = await tx.task.findUniqueOrThrow({
        where: { id: taskId },
        include: this.taskListInclude(),
      });
      return this.serializeTask(full);
    });
  }

  async remove(org: ActiveOrgContext, user: AuthenticatedUser, taskId: string): Promise<void> {
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      await this.access.assertAccess(org, user.id, task.projectId, [Permission.TASK_DELETE], tx);
      await tx.task.update({ where: { id: taskId }, data: { deletedAt: new Date() } });
      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId: task.projectId,
          actorId: user.id,
          entityType: 'task',
          entityId: taskId,
          action: 'task.deleted',
          metadata: { taskKey: task.taskKey },
        },
        tx,
      );
    });
  }

  // Labels
  async listLabels(orgId: string) {
    return this.prisma.runInContext({ organizationId: orgId }, async (tx) =>
      tx.label.findMany({ where: { organizationId: orgId }, orderBy: { name: 'asc' } }),
    );
  }

  async createLabel(orgId: string, dto: CreateLabelDto) {
    return this.prisma.runInContext({ organizationId: orgId }, async (tx) =>
      tx.label.create({
        data: {
          organizationId: orgId,
          name: dto.name.trim(),
          colorHex: dto.colorHex ?? '#64748B',
        },
      }),
    );
  }

  // Dependencies with DAG cycle detection
  async addDependency(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateDependencyDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.DEPENDENCY_MANAGE]);
    const type = dto.type ?? DependencyType.BLOCKS;

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const tasks = await tx.task.findMany({
        where: {
          id: { in: [dto.sourceTaskId, dto.targetTaskId] },
          projectId,
          organizationId: org.organizationId,
          deletedAt: null,
        },
        select: { id: true, taskKey: true },
      });
      if (tasks.length !== 2) {
        throw new BadRequestException('Both tasks must belong to this project.');
      }

      if (type === DependencyType.BLOCKS) {
        const existingEdges = await tx.taskDependency.findMany({
          where: { projectId, organizationId: org.organizationId, type: DependencyType.BLOCKS },
          select: { sourceTaskId: true, targetTaskId: true },
        });
        const cycle = findDependencyCycle(existingEdges, {
          sourceTaskId: dto.sourceTaskId,
          targetTaskId: dto.targetTaskId,
        });
        if (cycle) {
          const allTasks = await tx.task.findMany({
            where: { id: { in: cycle } },
            select: { id: true, taskKey: true },
          });
          const keyMap = new Map(allTasks.map((t) => [t.id, t.taskKey]));
          throw new ConflictException({
            message: 'Adding this dependency would create a circular blocking chain.',
            details: { cycle: cycle.map((id) => keyMap.get(id) ?? id) },
          });
        }
      }

      return tx.taskDependency.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          sourceTaskId: dto.sourceTaskId,
          targetTaskId: dto.targetTaskId,
          type,
          lagDays: dto.lagDays ?? 0,
        },
      });
    });
  }

  async removeDependency(org: ActiveOrgContext, user: AuthenticatedUser, dependencyId: string) {
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const dep = await tx.taskDependency.findFirst({
        where: { id: dependencyId, organizationId: org.organizationId },
      });
      if (!dep) throw new NotFoundException('Dependency not found.');
      await this.access.assertAccess(
        org,
        user.id,
        dep.projectId,
        [Permission.DEPENDENCY_MANAGE],
        tx,
      );
      await tx.taskDependency.delete({ where: { id: dependencyId } });
    });
  }

  // Comments with @email mention notifications
  async addComment(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    taskId: string,
    dto: CreateCommentDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      const access = await this.access.assertAccess(
        org,
        user.id,
        task.projectId,
        [Permission.COMMENT_CREATE],
        tx,
      );

      const comment = await tx.taskComment.create({
        data: {
          organizationId: org.organizationId,
          projectId: task.projectId,
          taskId,
          authorId: user.id,
          parentCommentId: dto.parentCommentId ?? null,
          bodyMd: dto.bodyMd.trim(),
          isInternal: access.isViewer ? false : (dto.isInternal ?? false),
        },
        include: { author: { select: { id: true, fullName: true, email: true } } },
      });

      const mentions = Array.from(
        dto.bodyMd.matchAll(/@([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g),
      ).map((m) => m[1]!.toLowerCase());
      if (mentions.length > 0) {
        const mentionedUsers = await tx.user.findMany({
          where: { email: { in: mentions }, id: { not: user.id } },
          select: { id: true },
        });
        for (const mu of mentionedUsers) {
          await this.notifications.notify(
            {
              organizationId: org.organizationId,
              userId: mu.id,
              type: 'MENTION',
              title: `Mentioned on ${task.taskKey}`,
              body: `${user.fullName} mentioned you: ${dto.bodyMd.slice(0, 120)}`,
              entityType: 'task',
              entityId: task.id,
            },
            tx,
          );
        }
      }

      return {
        id: comment.id,
        bodyMd: comment.bodyMd,
        isInternal: comment.isInternal,
        author: comment.author,
        createdAt: comment.createdAt.toISOString(),
      };
    });
  }

  // Discussions
  async listDiscussions(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.PROJECT_READ,
    ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.discussion.findMany({
        where: {
          organizationId: org.organizationId,
          projectId,
          ...(access.isViewer ? { isInternal: false } : {}),
        },
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
        include: {
          author: { select: { id: true, fullName: true } },
          posts: {
            where: { deletedAt: null },
            orderBy: { createdAt: 'asc' },
            include: { author: { select: { id: true, fullName: true } } },
          },
        },
      }),
    );
  }

  async createDiscussion(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateDiscussionDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.DISCUSSION_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.discussion.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          authorId: user.id,
          title: dto.title.trim(),
          bodyMd: dto.bodyMd.trim(),
          isPinned: dto.isPinned ?? false,
          isInternal: dto.isInternal ?? false,
        },
        include: { author: { select: { id: true, fullName: true } }, posts: true },
      }),
    );
  }

  async replyDiscussion(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    discussionId: string,
    bodyMd: string,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const disc = await tx.discussion.findFirst({
        where: { id: discussionId, organizationId: org.organizationId },
      });
      if (!disc) throw new NotFoundException('Discussion not found.');
      await this.access.assertAccess(org, user.id, disc.projectId, [Permission.COMMENT_CREATE], tx);

      return tx.discussionPost.create({
        data: {
          organizationId: org.organizationId,
          discussionId,
          authorId: user.id,
          bodyMd: bodyMd.trim(),
        },
        include: { author: { select: { id: true, fullName: true } } },
      });
    });
  }

  // Meeting notes, decisions & action items
  async listMeetingNotes(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.PROJECT_READ,
    ]);
    if (access.isViewer) throw new ForbiddenException('Meeting notes are internal only.');

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.meetingNote.findMany({
        where: { organizationId: org.organizationId, projectId },
        orderBy: { meetingDate: 'desc' },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          decisions: { include: { decidedBy: { select: { id: true, fullName: true } } } },
          actionItems: {
            include: {
              owner: { select: { id: true, fullName: true } },
              promotedTask: { select: { id: true, taskKey: true, status: true } },
            },
          },
        },
      }),
    );
  }

  async createMeetingNote(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateMeetingNoteDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.MEETING_NOTE_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.meetingNote.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          title: dto.title.trim(),
          meetingDate: new Date(dto.meetingDate),
          notesMd: dto.notesMd.trim(),
          attendeeIds: dto.attendeeIds ?? [],
          createdById: user.id,
        },
        include: {
          decisions: true,
          actionItems: true,
          createdBy: { select: { id: true, fullName: true } },
        },
      }),
    );
  }

  async addDecision(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    noteId: string,
    dto: CreateDecisionDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const note = await tx.meetingNote.findFirst({
        where: { id: noteId, organizationId: org.organizationId },
      });
      if (!note) throw new NotFoundException('Meeting note not found.');
      await this.access.assertAccess(
        org,
        user.id,
        note.projectId,
        [Permission.MEETING_NOTE_MANAGE],
        tx,
      );
      return tx.decision.create({
        data: {
          organizationId: org.organizationId,
          meetingNoteId: noteId,
          title: dto.title.trim(),
          rationale: dto.rationale?.trim() || null,
          decidedById: user.id,
        },
      });
    });
  }

  async addActionItem(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    noteId: string,
    dto: CreateActionItemDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const note = await tx.meetingNote.findFirst({
        where: { id: noteId, organizationId: org.organizationId },
      });
      if (!note) throw new NotFoundException('Meeting note not found.');
      await this.access.assertAccess(
        org,
        user.id,
        note.projectId,
        [Permission.MEETING_NOTE_MANAGE],
        tx,
      );
      return tx.actionItem.create({
        data: {
          organizationId: org.organizationId,
          meetingNoteId: noteId,
          description: dto.description.trim(),
          ownerId: dto.ownerId ?? null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        },
      });
    });
  }

  async promoteActionItemToTask(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    actionItemId: string,
  ) {
    const item = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const found = await tx.actionItem.findFirst({
          where: { id: actionItemId, organizationId: org.organizationId },
          include: { meetingNote: { select: { projectId: true } } },
        });
        if (!found) throw new NotFoundException('Action item not found.');
        if (found.promotedTaskId) {
          throw new ConflictException('Action item has already been promoted to a task.');
        }
        return found;
      },
    );

    const createdTask = await this.create(org, user, item.meetingNote.projectId, {
      title: item.description.slice(0, 200),
      dueDate: item.dueDate?.toISOString().slice(0, 10),
      assigneeIds: item.ownerId ? [item.ownerId] : undefined,
    });

    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      await tx.actionItem.update({
        where: { id: actionItemId },
        data: { status: 'PROMOTED', promotedTaskId: createdTask.id },
      });
    });

    return createdTask;
  }

  private taskListInclude() {
    return {
      project: { select: { id: true, key: true, name: true } },
      assignees: {
        include: { user: { select: { id: true, fullName: true, email: true } } },
      },
      labels: { include: { label: true } },
      _count: {
        select: {
          subtasks: { where: { deletedAt: null } },
          comments: { where: { deletedAt: null } },
        },
      },
    } as const;
  }

  private serializeTask(r: any) {
    return {
      id: r.id,
      projectId: r.projectId,
      projectKey: r.project?.key,
      projectName: r.project?.name,
      taskKey: r.taskKey,
      title: r.title,
      type: r.type,
      status: r.status,
      priority: r.priority,
      startDate: r.startDate ? r.startDate.toISOString().slice(0, 10) : null,
      dueDate: r.dueDate ? r.dueDate.toISOString().slice(0, 10) : null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      estimatedHours: Number(r.estimatedHours),
      actualHours: Number(r.actualHours),
      storyPoints: r.storyPoints,
      position: r.position,
      isInternal: r.isInternal,
      version: r.version,
      assignees: (r.assignees ?? []).map((a: any) => a.user),
      labels: (r.labels ?? []).map((tl: any) => tl.label),
      subtaskCount: r._count?.subtasks ?? 0,
      commentCount: r._count?.comments ?? 0,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
