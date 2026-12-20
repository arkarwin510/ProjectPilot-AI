import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DependencyType,
  MemberStatus,
  Permission,
  Priority,
  SprintStatus,
  SprintTaskOutcome,
  TaskStatus,
} from '@projectpilot/shared-types';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectAccessService } from '../projects/project-access.service';

export class CreateEpicDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  targetDate?: string;
}

export class CreateStoryDto {
  @IsOptional()
  @IsUUID()
  epicId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  narrative?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  acceptanceCriteria?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  storyPoints?: number;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;
}

export class CreateSprintDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  goal?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpdateSprintDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  goal?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroWentWell?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroToImprove?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroActionItems?: string;
}

export class SetSprintTasksDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  taskIds!: string[];
}

export class CompleteSprintDto {
  @IsEnum(['BACKLOG', 'NEXT_SPRINT'])
  unfinishedDisposition!: 'BACKLOG' | 'NEXT_SPRINT';

  @IsOptional()
  @IsUUID()
  targetSprintId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroWentWell?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroToImprove?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  retroActionItems?: string;
}

@Injectable()
export class AgileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  // Epics
  async listEpics(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.TASK_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const epics = await tx.epic.findMany({
        where: { organizationId: org.organizationId, projectId },
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        include: {
          stories: {
            include: {
              tasks: { where: { deletedAt: null }, select: { status: true, storyPoints: true } },
            },
          },
        },
      });
      return epics.map((e) => {
        const allTasks = e.stories.flatMap((s) => s.tasks);
        const done = allTasks.filter((t) => t.status === TaskStatus.DONE).length;
        return {
          id: e.id,
          title: e.title,
          description: e.description,
          color: e.color,
          status: e.status,
          startDate: e.startDate?.toISOString().slice(0, 10) ?? null,
          targetDate: e.targetDate?.toISOString().slice(0, 10) ?? null,
          storyCount: e.stories.length,
          taskCount: allTasks.length,
          completedTaskCount: done,
          progressPercent: allTasks.length > 0 ? Math.round((done / allTasks.length) * 100) : 0,
        };
      });
    });
  }

  async createEpic(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateEpicDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.EPIC_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const count = await tx.epic.count({ where: { projectId } });
      return tx.epic.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          color: dto.color ?? '#2563EB',
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
          position: count,
          ownerId: user.id,
        },
      });
    });
  }

  // User Stories / Product Backlog
  async listStories(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [Permission.TASK_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.userStory.findMany({
        where: {
          organizationId: org.organizationId,
          projectId,
          ...(access.isViewer ? { isInternal: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        include: {
          epic: { select: { id: true, title: true, color: true } },
          tasks: {
            where: { deletedAt: null },
            select: { id: true, taskKey: true, title: true, status: true, storyPoints: true },
          },
        },
      }),
    );
  }

  async createStory(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateStoryDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.STORY_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const proj = await tx.project.update({
        where: { id: projectId },
        data: { storySeqCounter: { increment: 1 } },
        select: { key: true, storySeqCounter: true },
      });
      return tx.userStory.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          epicId: dto.epicId ?? null,
          storyKey: `${proj.key}-S${proj.storySeqCounter}`,
          title: dto.title.trim(),
          narrative: dto.narrative?.trim() || null,
          acceptanceCriteria: dto.acceptanceCriteria?.trim() || null,
          storyPoints: dto.storyPoints ?? null,
          priority: dto.priority ?? Priority.MEDIUM,
        },
      });
    });
  }

  // Sprints
  async listSprints(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.TASK_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const sprints = await tx.sprint.findMany({
        where: { organizationId: org.organizationId, projectId },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          tasks: {
            include: {
              task: {
                select: {
                  id: true,
                  taskKey: true,
                  title: true,
                  status: true,
                  priority: true,
                  storyPoints: true,
                  estimatedHours: true,
                  assignees: { include: { user: { select: { id: true, fullName: true } } } },
                },
              },
            },
          },
          snapshots: { orderBy: { snapshotDate: 'asc' } },
        },
      });
      return sprints.map((s) => ({
        id: s.id,
        projectId: s.projectId,
        name: s.name,
        goal: s.goal,
        status: s.status,
        startDate: s.startDate?.toISOString().slice(0, 10) ?? null,
        endDate: s.endDate?.toISOString().slice(0, 10) ?? null,
        committedPoints: s.committedPoints,
        completedPoints: s.completedPoints,
        retroWentWell: s.retroWentWell,
        retroToImprove: s.retroToImprove,
        retroActionItems: s.retroActionItems,
        tasks: s.tasks.map((st) => ({
          sprintTaskId: st.id,
          outcome: st.outcome,
          pointsSnapshot: st.pointsSnapshot,
          task: {
            ...st.task,
            estimatedHours: Number(st.task.estimatedHours),
            assignees: st.task.assignees.map((a) => a.user),
          },
        })),
        snapshots: s.snapshots.map((sn) => ({
          date: sn.snapshotDate.toISOString().slice(0, 10),
          remainingPoints: sn.remainingPoints,
          completedPoints: sn.completedPoints,
          scopeTotalPoints: sn.scopeTotalPoints,
        })),
      }));
    });
  }

  async listActiveSprintsAcrossOrg(org: ActiveOrgContext, user: AuthenticatedUser) {
    const projectIds = await this.access.listAccessibleProjectIds(org, user.id);
    if (projectIds.length === 0) return [];
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.sprint.findMany({
        where: {
          organizationId: org.organizationId,
          projectId: { in: projectIds },
          status: { in: [SprintStatus.ACTIVE, SprintStatus.PLANNED] },
        },
        orderBy: [{ status: 'asc' }, { endDate: 'asc' }],
        include: {
          project: { select: { id: true, key: true, name: true } },
          tasks: {
            include: {
              task: { select: { status: true, storyPoints: true } },
            },
          },
        },
      }),
    );
  }

  async createSprint(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateSprintDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.SPRINT_MANAGE]);
    if (dto.startDate && dto.endDate && new Date(dto.endDate) < new Date(dto.startDate)) {
      throw new BadRequestException('Sprint end date must not precede start date.');
    }
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.sprint.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          name: dto.name.trim(),
          goal: dto.goal?.trim() || null,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          endDate: dto.endDate ? new Date(dto.endDate) : null,
        },
      }),
    );
  }

  async updateSprint(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    sprintId: string,
    dto: UpdateSprintDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, organizationId: org.organizationId },
      });
      if (!sprint) throw new NotFoundException('Sprint not found.');
      await this.access.assertAccess(
        org,
        user.id,
        sprint.projectId,
        [Permission.SPRINT_MANAGE],
        tx,
      );
      return tx.sprint.update({
        where: { id: sprintId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.goal !== undefined ? { goal: dto.goal.trim() || null } : {}),
          ...(dto.startDate !== undefined ? { startDate: new Date(dto.startDate) } : {}),
          ...(dto.endDate !== undefined ? { endDate: new Date(dto.endDate) } : {}),
          ...(dto.retroWentWell !== undefined ? { retroWentWell: dto.retroWentWell } : {}),
          ...(dto.retroToImprove !== undefined ? { retroToImprove: dto.retroToImprove } : {}),
          ...(dto.retroActionItems !== undefined ? { retroActionItems: dto.retroActionItems } : {}),
        },
      });
    });
  }

  async setSprintTasks(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    sprintId: string,
    taskIds: string[],
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, organizationId: org.organizationId },
      });
      if (!sprint) throw new NotFoundException('Sprint not found.');
      if (sprint.status === SprintStatus.COMPLETED) {
        throw new BadRequestException('Cannot modify tasks of a completed sprint.');
      }
      await this.access.assertAccess(
        org,
        user.id,
        sprint.projectId,
        [Permission.SPRINT_MANAGE],
        tx,
      );

      const tasks = await tx.task.findMany({
        where: { id: { in: taskIds }, projectId: sprint.projectId, deletedAt: null },
        select: { id: true, storyPoints: true, status: true },
      });
      if (tasks.length !== taskIds.length) {
        throw new BadRequestException('All tasks must exist in the sprint project.');
      }

      await tx.sprintTask.deleteMany({ where: { sprintId, organizationId: org.organizationId } });
      let committedPoints = 0;
      let completedPoints = 0;
      for (const t of tasks) {
        const pts = t.storyPoints ?? 0;
        committedPoints += pts;
        if (t.status === TaskStatus.DONE) completedPoints += pts;
        await tx.sprintTask.create({
          data: {
            organizationId: org.organizationId,
            sprintId,
            taskId: t.id,
            outcome:
              sprint.status === SprintStatus.ACTIVE
                ? SprintTaskOutcome.ADDED_MID_SPRINT
                : SprintTaskOutcome.COMMITTED,
            pointsSnapshot: pts,
          },
        });
      }

      return tx.sprint.update({
        where: { id: sprintId },
        data: { committedPoints, completedPoints },
      });
    });
  }

  async startSprint(org: ActiveOrgContext, user: AuthenticatedUser, sprintId: string) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, organizationId: org.organizationId },
        include: {
          tasks: {
            include: {
              task: { select: { storyPoints: true, estimatedHours: true, status: true } },
            },
          },
        },
      });
      if (!sprint) throw new NotFoundException('Sprint not found.');
      await this.access.assertAccess(org, user.id, sprint.projectId, [Permission.SPRINT_START], tx);

      if (sprint.status !== SprintStatus.PLANNED) {
        throw new BadRequestException('Only planned sprints can be started.');
      }

      const active = await tx.sprint.findFirst({
        where: { projectId: sprint.projectId, status: SprintStatus.ACTIVE },
      });
      if (active) {
        throw new ConflictException(
          `Another sprint ("${active.name}") is already active in this project.`,
        );
      }

      const totalPoints = sprint.tasks.reduce((acc, st) => acc + (st.task.storyPoints ?? 0), 0);
      const donePoints = sprint.tasks
        .filter((st) => st.task.status === TaskStatus.DONE)
        .reduce((acc, st) => acc + (st.task.storyPoints ?? 0), 0);
      const remainingHours = sprint.tasks
        .filter((st) => st.task.status !== TaskStatus.DONE)
        .reduce((acc, st) => acc + Number(st.task.estimatedHours), 0);

      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);

      const updated = await tx.sprint.update({
        where: { id: sprintId },
        data: {
          status: SprintStatus.ACTIVE,
          startedAt: new Date(),
          startDate: sprint.startDate ?? today,
          endDate: sprint.endDate ?? new Date(today.getTime() + 14 * 86400000),
          committedPoints: totalPoints,
          completedPoints: donePoints,
        },
      });

      await tx.sprintSnapshot.upsert({
        where: { sprintId_snapshotDate: { sprintId, snapshotDate: today } },
        update: {
          remainingPoints: totalPoints - donePoints,
          completedPoints: donePoints,
          scopeTotalPoints: totalPoints,
          remainingHours,
        },
        create: {
          organizationId: org.organizationId,
          sprintId,
          snapshotDate: today,
          remainingPoints: totalPoints - donePoints,
          completedPoints: donePoints,
          scopeTotalPoints: totalPoints,
          remainingHours,
        },
      });

      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId: sprint.projectId,
          actorId: user.id,
          entityType: 'sprint',
          entityId: sprint.id,
          action: 'sprint.started',
          metadata: { name: sprint.name, committedPoints: totalPoints },
        },
        tx,
      );

      return updated;
    });
  }

  async completeSprint(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    sprintId: string,
    dto: CompleteSprintDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const sprint = await tx.sprint.findFirst({
        where: { id: sprintId, organizationId: org.organizationId },
        include: {
          tasks: {
            include: { task: { select: { id: true, status: true, storyPoints: true } } },
          },
        },
      });
      if (!sprint) throw new NotFoundException('Sprint not found.');
      await this.access.assertAccess(
        org,
        user.id,
        sprint.projectId,
        [Permission.SPRINT_COMPLETE],
        tx,
      );

      if (sprint.status !== SprintStatus.ACTIVE) {
        throw new BadRequestException('Only active sprints can be completed.');
      }

      if (dto.unfinishedDisposition === 'NEXT_SPRINT') {
        if (!dto.targetSprintId) {
          throw new BadRequestException(
            'targetSprintId is required when moving unfinished tasks to next sprint.',
          );
        }
        const target = await tx.sprint.findFirst({
          where: {
            id: dto.targetSprintId,
            projectId: sprint.projectId,
            status: SprintStatus.PLANNED,
          },
        });
        if (!target)
          throw new BadRequestException('Target planned sprint not found in this project.');
      }

      let completedPoints = 0;
      const carriedOverTaskIds: string[] = [];

      for (const st of sprint.tasks) {
        if (st.task.status === TaskStatus.DONE) {
          completedPoints += st.task.storyPoints ?? st.pointsSnapshot;
          await tx.sprintTask.update({
            where: { id: st.id },
            data: { outcome: SprintTaskOutcome.COMPLETED, resolvedAt: new Date() },
          });
        } else if (st.task.status !== TaskStatus.CANCELLED) {
          carriedOverTaskIds.push(st.task.id);
          await tx.sprintTask.update({
            where: { id: st.id },
            data: { outcome: SprintTaskOutcome.CARRIED_OVER, resolvedAt: new Date() },
          });
          if (dto.unfinishedDisposition === 'NEXT_SPRINT' && dto.targetSprintId) {
            await tx.sprintTask.upsert({
              where: { sprintId_taskId: { sprintId: dto.targetSprintId, taskId: st.task.id } },
              update: {},
              create: {
                organizationId: org.organizationId,
                sprintId: dto.targetSprintId,
                taskId: st.task.id,
                outcome: SprintTaskOutcome.COMMITTED,
                pointsSnapshot: st.task.storyPoints ?? 0,
              },
            });
          } else {
            await tx.task.update({
              where: { id: st.task.id },
              data: { status: TaskStatus.BACKLOG },
            });
          }
        }
      }

      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      await tx.sprintSnapshot.upsert({
        where: { sprintId_snapshotDate: { sprintId, snapshotDate: today } },
        update: { remainingPoints: 0, completedPoints, scopeTotalPoints: sprint.committedPoints },
        create: {
          organizationId: org.organizationId,
          sprintId,
          snapshotDate: today,
          remainingPoints: 0,
          completedPoints,
          scopeTotalPoints: sprint.committedPoints,
          remainingHours: 0,
        },
      });

      const updated = await tx.sprint.update({
        where: { id: sprintId },
        data: {
          status: SprintStatus.COMPLETED,
          completedPoints,
          completedAt: new Date(),
          ...(dto.retroWentWell !== undefined ? { retroWentWell: dto.retroWentWell } : {}),
          ...(dto.retroToImprove !== undefined ? { retroToImprove: dto.retroToImprove } : {}),
          ...(dto.retroActionItems !== undefined ? { retroActionItems: dto.retroActionItems } : {}),
        },
      });

      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId: sprint.projectId,
          actorId: user.id,
          entityType: 'sprint',
          entityId: sprint.id,
          action: 'sprint.completed',
          metadata: { completedPoints, carriedOverCount: carriedOverTaskIds.length },
        },
        tx,
      );

      return { ...updated, carriedOverCount: carriedOverTaskIds.length };
    });
  }

  async getVelocity(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.REPORT_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const completed = await tx.sprint.findMany({
        where: { organizationId: org.organizationId, projectId, status: SprintStatus.COMPLETED },
        orderBy: { completedAt: 'asc' },
        select: {
          id: true,
          name: true,
          committedPoints: true,
          completedPoints: true,
          completedAt: true,
        },
      });
      const avg =
        completed.length > 0
          ? Math.round(completed.reduce((s, x) => s + x.completedPoints, 0) / completed.length)
          : 0;
      return {
        sprints: completed.map((s) => ({
          id: s.id,
          name: s.name,
          committedPoints: s.committedPoints,
          completedPoints: s.completedPoints,
          completedAt: s.completedAt?.toISOString() ?? null,
        })),
        averageVelocity: avg,
      };
    });
  }

  // Roadmap, Gantt Timeline & Conflict Detection
  async getTimeline(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [Permission.TASK_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const [epics, milestones, tasks, dependencies] = await Promise.all([
        tx.epic.findMany({
          where: { projectId, organizationId: org.organizationId },
          orderBy: { startDate: 'asc' },
        }),
        tx.milestone.findMany({
          where: { projectId, organizationId: org.organizationId },
          orderBy: { dueDate: 'asc' },
        }),
        tx.task.findMany({
          where: {
            projectId,
            organizationId: org.organizationId,
            deletedAt: null,
            ...(access.isViewer ? { isInternal: false } : {}),
          },
          orderBy: [{ startDate: 'asc' }, { dueDate: 'asc' }],
          select: {
            id: true,
            taskKey: true,
            title: true,
            status: true,
            priority: true,
            startDate: true,
            dueDate: true,
          },
        }),
        tx.taskDependency.findMany({
          where: { projectId, organizationId: org.organizationId, type: DependencyType.BLOCKS },
        }),
      ]);

      const taskMap = new Map(tasks.map((t) => [t.id, t]));
      const conflicts: Array<{
        dependencyId: string;
        blockerKey: string;
        blockedKey: string;
        blockerDueDate: string;
        blockedStartDate: string;
        lagDays: number;
        suggestedStartDate: string;
      }> = [];

      for (const dep of dependencies) {
        const src = taskMap.get(dep.sourceTaskId);
        const tgt = taskMap.get(dep.targetTaskId);
        if (!src?.dueDate || !tgt?.startDate || src.status === TaskStatus.DONE) continue;
        const requiredStart = new Date(src.dueDate.getTime() + (dep.lagDays + 1) * 86400000);
        if (tgt.startDate < requiredStart) {
          conflicts.push({
            dependencyId: dep.id,
            blockerKey: src.taskKey,
            blockedKey: tgt.taskKey,
            blockerDueDate: src.dueDate.toISOString().slice(0, 10),
            blockedStartDate: tgt.startDate.toISOString().slice(0, 10),
            lagDays: dep.lagDays,
            suggestedStartDate: requiredStart.toISOString().slice(0, 10),
          });
        }
      }

      return {
        epics: epics.map((e) => ({
          id: e.id,
          title: e.title,
          color: e.color,
          status: e.status,
          startDate: e.startDate?.toISOString().slice(0, 10) ?? null,
          targetDate: e.targetDate?.toISOString().slice(0, 10) ?? null,
        })),
        milestones: milestones.map((m) => ({
          id: m.id,
          title: m.title,
          status: m.status,
          dueDate: m.dueDate.toISOString().slice(0, 10),
        })),
        tasks: tasks.map((t) => ({
          id: t.id,
          taskKey: t.taskKey,
          title: t.title,
          status: t.status,
          priority: t.priority,
          startDate: t.startDate?.toISOString().slice(0, 10) ?? null,
          dueDate: t.dueDate?.toISOString().slice(0, 10) ?? null,
        })),
        dependencies: dependencies.map((d) => ({
          id: d.id,
          sourceTaskId: d.sourceTaskId,
          targetTaskId: d.targetTaskId,
          type: d.type,
          lagDays: d.lagDays,
        })),
        conflicts,
      };
    });
  }

  async getPortfolioRoadmap(org: ActiveOrgContext, user: AuthenticatedUser) {
    const projectIds = await this.access.listAccessibleProjectIds(org, user.id);
    if (projectIds.length === 0) return [];
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const projects = await tx.project.findMany({
        where: { organizationId: org.organizationId, id: { in: projectIds } },
        orderBy: { startDate: 'asc' },
        include: {
          epics: { orderBy: { startDate: 'asc' } },
          milestones: { orderBy: { dueDate: 'asc' } },
        },
      });
      return projects.map((p) => ({
        id: p.id,
        key: p.key,
        name: p.name,
        status: p.status,
        startDate: p.startDate?.toISOString().slice(0, 10) ?? null,
        endDate: p.endDate?.toISOString().slice(0, 10) ?? null,
        epics: p.epics.map((e) => ({
          id: e.id,
          title: e.title,
          color: e.color,
          startDate: e.startDate?.toISOString().slice(0, 10) ?? null,
          targetDate: e.targetDate?.toISOString().slice(0, 10) ?? null,
        })),
        milestones: p.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          status: m.status,
          dueDate: m.dueDate.toISOString().slice(0, 10),
        })),
      }));
    });
  }

  async getWorkload(org: ActiveOrgContext, _user: AuthenticatedUser) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const members = await tx.organizationMember.findMany({
        where: { organizationId: org.organizationId, status: MemberStatus.ACTIVE },
        include: { user: { select: { id: true, fullName: true, email: true, jobTitle: true } } },
      });

      const activeTasks = await tx.task.findMany({
        where: {
          organizationId: org.organizationId,
          deletedAt: null,
          status: { notIn: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        },
        select: {
          id: true,
          estimatedHours: true,
          actualHours: true,
          storyPoints: true,
          dueDate: true,
          assignees: { select: { userId: true } },
        },
      });

      return members.map((m) => {
        const assigned = activeTasks.filter((t) => t.assignees.some((a) => a.userId === m.userId));
        const remainingHours = assigned.reduce((sum, t) => {
          const share = Math.max(1, t.assignees.length);
          return sum + Math.max(0, Number(t.estimatedHours) - Number(t.actualHours)) / share;
        }, 0);
        const capacity = Number(m.weeklyCapacityHours);
        const utilizationPercent = capacity > 0 ? Math.round((remainingHours / capacity) * 100) : 0;

        return {
          userId: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          jobTitle: m.user.jobTitle,
          role: m.role,
          weeklyCapacityHours: capacity,
          activeTaskCount: assigned.length,
          allocatedHours: Number(remainingHours.toFixed(1)),
          utilizationPercent,
          overloaded: utilizationPercent > 100,
        };
      });
    });
  }
}
