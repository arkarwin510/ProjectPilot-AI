import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MemberStatus,
  MilestoneStatus,
  OrgRole,
  Permission,
  PROJECT_STATUS_TRANSITIONS,
  ProjectHealth,
  ProjectStatus,
  TaskStatus,
} from '@projectpilot/shared-types';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { buildPaginationMeta } from '../common/dto/pagination.dto';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AddProjectMemberDto,
  CreateDeliverableDto,
  CreateMilestoneDto,
  CreateProjectDto,
  QueryProjectsDto,
  UpdateDeliverableDto,
  UpdateMilestoneDto,
  UpdateProjectDto,
} from './dto/projects.dto';
import { ProjectAccessService } from './project-access.service';

export function computeProjectHealth(metrics: {
  totalTasks: number;
  overdueTasks: number;
  blockedTasks: number;
  missedMilestones: number;
}): { health: ProjectHealth; reasons: string[] } {
  const reasons: string[] = [];
  const overdueRatio = metrics.totalTasks > 0 ? metrics.overdueTasks / metrics.totalTasks : 0;

  if (metrics.missedMilestones > 0) {
    reasons.push(`${metrics.missedMilestones} missed/overdue milestone(s)`);
  }
  if (metrics.overdueTasks > 0) {
    reasons.push(`${metrics.overdueTasks} overdue task(s)`);
  }
  if (metrics.blockedTasks > 0) {
    reasons.push(`${metrics.blockedTasks} blocked task(s)`);
  }

  if (metrics.missedMilestones >= 2 || overdueRatio >= 0.3 || metrics.blockedTasks >= 3) {
    return { health: ProjectHealth.CRITICAL, reasons };
  }
  if (metrics.missedMilestones >= 1 || metrics.overdueTasks >= 1 || metrics.blockedTasks >= 1) {
    return { health: ProjectHealth.AT_RISK, reasons };
  }
  return {
    health: ProjectHealth.ON_TRACK,
    reasons: ['No overdue tasks, blockers, or missed milestones'],
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly notifications: NotificationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async list(org: ActiveOrgContext, user: AuthenticatedUser, query: QueryProjectsDto) {
    const accessibleIds = await this.access.listAccessibleProjectIds(org, user.id);
    if (accessibleIds.length === 0) {
      return { data: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }

    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ProjectWhereInput = {
      organizationId: org.organizationId,
      id: { in: accessibleIds },
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { key: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const [projects, total] = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) =>
        Promise.all([
          tx.project.findMany({
            where,
            skip,
            take: query.limit,
            orderBy: { updatedAt: query.sortOrder },
            include: {
              manager: { select: { id: true, fullName: true, email: true } },
              _count: { select: { members: true, milestones: true } },
              tasks: {
                where: { deletedAt: null },
                select: { status: true, dueDate: true },
              },
              milestones: { select: { status: true, dueDate: true } },
            },
          }),
          tx.project.count({ where }),
        ]),
    );

    return {
      data: projects.map((p) => {
        const activeTasks = p.tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
        const completedTasks = activeTasks.filter((t) => t.status === TaskStatus.DONE).length;
        const overdueTasks = activeTasks.filter(
          (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < today,
        ).length;
        const blockedTasks = activeTasks.filter((t) => t.status === TaskStatus.BLOCKED).length;
        const missedMilestones = p.milestones.filter(
          (m) =>
            m.status === MilestoneStatus.MISSED ||
            (m.status !== MilestoneStatus.COMPLETED && m.dueDate < today),
        ).length;
        const healthResult = computeProjectHealth({
          totalTasks: activeTasks.length,
          overdueTasks,
          blockedTasks,
          missedMilestones,
        });

        return {
          id: p.id,
          key: p.key,
          name: p.name,
          description: p.description,
          status: p.status,
          priority: p.priority,
          startDate: p.startDate?.toISOString().slice(0, 10) ?? null,
          endDate: p.endDate?.toISOString().slice(0, 10) ?? null,
          manager: p.manager,
          estimatedEffortHours: Number(p.estimatedEffortHours),
          memberCount: p._count.members,
          milestoneCount: p._count.milestones,
          taskCount: activeTasks.length,
          completedTaskCount: completedTasks,
          overdueTaskCount: overdueTasks,
          blockedTaskCount: blockedTasks,
          progressPercent:
            activeTasks.length > 0 ? Math.round((completedTasks / activeTasks.length) * 100) : 0,
          health: healthResult.health,
          healthReasons: healthResult.reasons,
          updatedAt: p.updatedAt.toISOString(),
        };
      }),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async create(org: ActiveOrgContext, user: AuthenticatedUser, dto: CreateProjectDto) {
    if (dto.startDate && dto.endDate && new Date(dto.endDate) < new Date(dto.startDate)) {
      throw new BadRequestException('Project end date cannot be earlier than start date.');
    }

    const managerId = dto.managerId ?? user.id;

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const dup = await tx.project.findFirst({
        where: { organizationId: org.organizationId, key: dto.key.toUpperCase() },
      });
      if (dup) {
        throw new ConflictException(
          `Project key "${dto.key}" already exists in this organization.`,
        );
      }

      const managerMember = await tx.organizationMember.findFirst({
        where: {
          organizationId: org.organizationId,
          userId: managerId,
          status: MemberStatus.ACTIVE,
        },
      });
      if (!managerMember) {
        throw new BadRequestException('Project manager must be an active organization member.');
      }

      const project = await tx.project.create({
        data: {
          organizationId: org.organizationId,
          key: dto.key.toUpperCase(),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          objectives: dto.objectives?.trim() || null,
          scopeSummary: dto.scopeSummary?.trim() || null,
          priority: dto.priority,
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          endDate: dto.endDate ? new Date(dto.endDate) : null,
          managerId,
          estimatedEffortHours: dto.estimatedEffortHours ?? 0,
        },
      });

      await tx.projectMember.create({
        data: {
          organizationId: org.organizationId,
          projectId: project.id,
          userId: managerId,
          role: OrgRole.PROJECT_MANAGER,
        },
      });

      if (managerId !== user.id) {
        await tx.projectMember.upsert({
          where: { projectId_userId: { projectId: project.id, userId: user.id } },
          update: {},
          create: {
            organizationId: org.organizationId,
            projectId: project.id,
            userId: user.id,
            role: org.role,
          },
        });
      }

      if (dto.initialBudget !== undefined && dto.initialBudget >= 0) {
        await tx.projectBudget.create({
          data: {
            organizationId: org.organizationId,
            projectId: project.id,
            totalBudget: dto.initialBudget,
            currency: dto.currency ?? 'USD',
          },
        });
      }

      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId: project.id,
          actorId: user.id,
          entityType: 'project',
          entityId: project.id,
          action: 'project.created',
          metadata: { key: project.key, name: project.name },
        },
        tx,
      );

      return project;
    });
  }

  async getById(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.PROJECT_READ,
    ]);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, organizationId: org.organizationId },
        include: {
          manager: { select: { id: true, fullName: true, email: true } },
          members: {
            include: {
              user: { select: { id: true, fullName: true, email: true, jobTitle: true } },
            },
            orderBy: { joinedAt: 'asc' },
          },
          teams: {
            include: { team: { select: { id: true, name: true } } },
          },
          milestones: {
            orderBy: { dueDate: 'asc' },
            include: {
              owner: { select: { id: true, fullName: true } },
              deliverables: {
                where: access.isViewer ? { isInternal: false } : {},
              },
            },
          },
          deliverables: {
            where: access.isViewer ? { isInternal: false } : {},
            orderBy: { createdAt: 'asc' },
          },
          tasks: {
            where: { deletedAt: null, ...(access.isViewer ? { isInternal: false } : {}) },
            select: { status: true, dueDate: true, estimatedHours: true, actualHours: true },
          },
        },
      });
      if (!project) throw new NotFoundException('Project not found.');

      const activeTasks = project.tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
      const completedTasks = activeTasks.filter((t) => t.status === TaskStatus.DONE).length;
      const overdueTasks = activeTasks.filter(
        (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < today,
      ).length;
      const blockedTasks = activeTasks.filter((t) => t.status === TaskStatus.BLOCKED).length;
      const missedMilestones = project.milestones.filter(
        (m) =>
          m.status === MilestoneStatus.MISSED ||
          (m.status !== MilestoneStatus.COMPLETED && m.dueDate < today),
      ).length;
      const health = computeProjectHealth({
        totalTasks: activeTasks.length,
        overdueTasks,
        blockedTasks,
        missedMilestones,
      });

      return {
        id: project.id,
        key: project.key,
        name: project.name,
        description: project.description,
        objectives: project.objectives,
        scopeSummary: project.scopeSummary,
        status: project.status,
        priority: project.priority,
        startDate: project.startDate?.toISOString().slice(0, 10) ?? null,
        endDate: project.endDate?.toISOString().slice(0, 10) ?? null,
        manager: project.manager,
        estimatedEffortHours: Number(project.estimatedEffortHours),
        actualHoursLogged: activeTasks.reduce((sum, t) => sum + Number(t.actualHours), 0),
        taskEstimatedHours: activeTasks.reduce((sum, t) => sum + Number(t.estimatedHours), 0),
        taskCount: activeTasks.length,
        completedTaskCount: completedTasks,
        overdueTaskCount: overdueTasks,
        blockedTaskCount: blockedTasks,
        progressPercent:
          activeTasks.length > 0 ? Math.round((completedTasks / activeTasks.length) * 100) : 0,
        health: health.health,
        healthReasons: health.reasons,
        effectiveRole: access.effectiveRole,
        permissions: access.permissions,
        members: project.members.map((m) => ({
          id: m.id,
          userId: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          jobTitle: m.user.jobTitle,
          role: m.role,
          allocationPercent: m.allocationPercent,
        })),
        teams: project.teams.map((pt) => pt.team),
        milestones: project.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          description: m.description,
          status: m.status,
          dueDate: m.dueDate.toISOString().slice(0, 10),
          completedAt: m.completedAt?.toISOString() ?? null,
          owner: m.owner,
          deliverableCount: m.deliverables.length,
        })),
        deliverables: project.deliverables.map((d) => ({
          id: d.id,
          milestoneId: d.milestoneId,
          title: d.title,
          description: d.description,
          acceptanceCriteria: d.acceptanceCriteria,
          status: d.status,
          dueDate: d.dueDate?.toISOString().slice(0, 10) ?? null,
          isInternal: d.isInternal,
        })),
        archivedAt: project.archivedAt?.toISOString() ?? null,
        createdAt: project.createdAt.toISOString(),
        updatedAt: project.updatedAt.toISOString(),
      };
    });
  }

  async update(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: UpdateProjectDto,
  ) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.PROJECT_UPDATE,
    ]);
    if (access.projectStatus === ProjectStatus.ARCHIVED) {
      throw new BadRequestException('Archived projects are read-only until restored.');
    }

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const updated = await tx.project.update({
        where: { id: projectId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.objectives !== undefined ? { objectives: dto.objectives.trim() || null } : {}),
          ...(dto.scopeSummary !== undefined
            ? { scopeSummary: dto.scopeSummary.trim() || null }
            : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.startDate !== undefined
            ? { startDate: dto.startDate ? new Date(dto.startDate) : null }
            : {}),
          ...(dto.endDate !== undefined
            ? { endDate: dto.endDate ? new Date(dto.endDate) : null }
            : {}),
          ...(dto.managerId !== undefined ? { managerId: dto.managerId } : {}),
          ...(dto.estimatedEffortHours !== undefined
            ? { estimatedEffortHours: dto.estimatedEffortHours }
            : {}),
        },
      });
      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId,
          actorId: user.id,
          entityType: 'project',
          entityId: projectId,
          action: 'project.updated',
          metadata: { fields: Object.keys(dto) },
        },
        tx,
      );
      return updated;
    });
  }

  async transitionStatus(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    nextStatus: ProjectStatus,
  ) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.PROJECT_STATUS_TRANSITION,
    ]);
    const currentStatus = access.projectStatus as ProjectStatus;

    if (currentStatus === ProjectStatus.ARCHIVED && org.role !== OrgRole.ORG_ADMIN) {
      throw new ForbiddenException('Only Organization Admins can restore archived projects.');
    }

    const allowed = PROJECT_STATUS_TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Invalid project status transition: ${currentStatus} -> ${nextStatus}. Allowed: ${allowed.join(', ')}`,
      );
    }

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const updated = await tx.project.update({
        where: { id: projectId },
        data: {
          status: nextStatus,
          archivedAt: nextStatus === ProjectStatus.ARCHIVED ? new Date() : null,
        },
      });
      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId,
          actorId: user.id,
          entityType: 'project',
          entityId: projectId,
          action: 'project.status_changed',
          metadata: { from: currentStatus, to: nextStatus },
        },
        tx,
      );
      if (nextStatus === ProjectStatus.ARCHIVED || currentStatus === ProjectStatus.ARCHIVED) {
        await this.auditLogs.record(
          {
            organizationId: org.organizationId,
            actorId: user.id,
            action: nextStatus === ProjectStatus.ARCHIVED ? 'project.archived' : 'project.restored',
            targetType: 'project',
            targetId: projectId,
          },
          tx,
        );
      }
      return updated;
    });
  }

  async addMember(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: AddProjectMemberDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.PROJECT_MEMBERS_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const active = await tx.organizationMember.findFirst({
        where: {
          organizationId: org.organizationId,
          userId: dto.userId,
          status: MemberStatus.ACTIVE,
        },
      });
      if (!active) throw new BadRequestException('User must be an active organization member.');

      return tx.projectMember.upsert({
        where: { projectId_userId: { projectId, userId: dto.userId } },
        update: { role: dto.role, allocationPercent: dto.allocationPercent ?? 100 },
        create: {
          organizationId: org.organizationId,
          projectId,
          userId: dto.userId,
          role: dto.role,
          allocationPercent: dto.allocationPercent ?? 100,
        },
      });
    });
  }

  async removeMember(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    memberUserId: string,
  ): Promise<void> {
    await this.access.assertAccess(org, user.id, projectId, [Permission.PROJECT_MEMBERS_MANAGE]);
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      await tx.projectMember.deleteMany({
        where: { organizationId: org.organizationId, projectId, userId: memberUserId },
      });
    });
  }

  async assignTeam(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    teamId: string,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.PROJECT_MEMBERS_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const team = await tx.team.findFirst({
        where: { id: teamId, organizationId: org.organizationId },
      });
      if (!team) throw new NotFoundException('Team not found.');
      return tx.projectTeam.upsert({
        where: { projectId_teamId: { projectId, teamId } },
        update: {},
        create: { organizationId: org.organizationId, projectId, teamId },
      });
    });
  }

  async getActivity(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.PROJECT_READ]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const logs = await tx.activityLog.findMany({
        where: { organizationId: org.organizationId, projectId },
        orderBy: { createdAt: 'desc' },
        take: 60,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
      });
      return logs.map((l) => ({
        id: l.id,
        entityType: l.entityType,
        entityId: l.entityId,
        action: l.action,
        metadata: l.metadataJson,
        actor: l.actor,
        createdAt: l.createdAt.toISOString(),
      }));
    });
  }

  async createMilestone(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateMilestoneDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.MILESTONE_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const count = await tx.milestone.count({ where: { projectId } });
      const ms = await tx.milestone.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          ownerId: dto.ownerId ?? user.id,
          dueDate: new Date(dto.dueDate),
          position: count,
        },
      });
      await this.notifications.recordActivity(
        {
          organizationId: org.organizationId,
          projectId,
          actorId: user.id,
          entityType: 'milestone',
          entityId: ms.id,
          action: 'milestone.created',
          metadata: { title: ms.title, dueDate: dto.dueDate },
        },
        tx,
      );
      return ms;
    });
  }

  async updateMilestone(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    milestoneId: string,
    dto: UpdateMilestoneDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.milestone.findFirst({
        where: { id: milestoneId, organizationId: org.organizationId },
      });
      if (!existing) throw new NotFoundException('Milestone not found.');
      await this.access.assertAccess(
        org,
        user.id,
        existing.projectId,
        [Permission.MILESTONE_MANAGE],
        tx,
      );

      return tx.milestone.update({
        where: { id: milestoneId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.ownerId !== undefined ? { ownerId: dto.ownerId } : {}),
          ...(dto.dueDate !== undefined ? { dueDate: new Date(dto.dueDate) } : {}),
          ...(dto.status !== undefined
            ? {
                status: dto.status,
                completedAt: dto.status === MilestoneStatus.COMPLETED ? new Date() : null,
              }
            : {}),
        },
      });
    });
  }

  async deleteMilestone(org: ActiveOrgContext, user: AuthenticatedUser, milestoneId: string) {
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.milestone.findFirst({
        where: { id: milestoneId, organizationId: org.organizationId },
      });
      if (!existing) throw new NotFoundException('Milestone not found.');
      await this.access.assertAccess(
        org,
        user.id,
        existing.projectId,
        [Permission.MILESTONE_MANAGE],
        tx,
      );
      await tx.milestone.delete({ where: { id: milestoneId } });
    });
  }

  async createDeliverable(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateDeliverableDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.DELIVERABLE_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.deliverable.create({
        data: {
          organizationId: org.organizationId,
          projectId,
          milestoneId: dto.milestoneId ?? null,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          acceptanceCriteria: dto.acceptanceCriteria?.trim() || null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          isInternal: dto.isInternal ?? false,
        },
      }),
    );
  }

  async updateDeliverable(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    deliverableId: string,
    dto: UpdateDeliverableDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const existing = await tx.deliverable.findFirst({
        where: { id: deliverableId, organizationId: org.organizationId },
      });
      if (!existing) throw new NotFoundException('Deliverable not found.');
      await this.access.assertAccess(
        org,
        user.id,
        existing.projectId,
        [Permission.DELIVERABLE_MANAGE],
        tx,
      );

      return tx.deliverable.update({
        where: { id: deliverableId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.acceptanceCriteria !== undefined
            ? { acceptanceCriteria: dto.acceptanceCriteria.trim() || null }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          ...(dto.isInternal !== undefined ? { isInternal: dto.isInternal } : {}),
        },
      });
    });
  }
}
