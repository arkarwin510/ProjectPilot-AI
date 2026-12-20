import { Injectable } from '@nestjs/common';
import {
  InvitationStatus,
  MemberStatus,
  MilestoneStatus,
  Permission,
  ProjectHealth,
  ProjectStatus,
  TaskStatus,
} from '@projectpilot/shared-types';
import { BudgetsService } from '../budgets/budgets.service';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { ProjectAccessService } from '../projects/project-access.service';
import { computeProjectHealth } from '../projects/projects.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly budgets: BudgetsService,
  ) {}

  async getOverview(org: ActiveOrgContext, user: AuthenticatedUser) {
    const projectIds = await this.access.listAccessibleProjectIds(org, user.id);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const next14 = new Date(today.getTime() + 14 * 86400000);

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const [memberCount, pendingInvites, projects, tasks, milestones, recentActivity] =
        await Promise.all([
          tx.organizationMember.count({
            where: { organizationId: org.organizationId, status: MemberStatus.ACTIVE },
          }),
          tx.organizationInvitation.count({
            where: {
              organizationId: org.organizationId,
              status: InvitationStatus.PENDING,
              expiresAt: { gt: new Date() },
            },
          }),
          projectIds.length
            ? tx.project.findMany({
                where: { id: { in: projectIds }, organizationId: org.organizationId },
                select: { id: true, key: true, name: true, status: true },
              })
            : Promise.resolve([]),
          projectIds.length
            ? tx.task.findMany({
                where: { projectId: { in: projectIds }, deletedAt: null },
                select: { projectId: true, status: true, dueDate: true, priority: true },
              })
            : Promise.resolve([]),
          projectIds.length
            ? tx.milestone.findMany({
                where: { projectId: { in: projectIds } },
                orderBy: { dueDate: 'asc' },
                include: { project: { select: { key: true, name: true } } },
              })
            : Promise.resolve([]),
          projectIds.length
            ? tx.activityLog.findMany({
                where: { organizationId: org.organizationId, projectId: { in: projectIds } },
                orderBy: { createdAt: 'desc' },
                take: 12,
                include: {
                  actor: { select: { fullName: true } },
                  project: { select: { key: true, name: true } },
                },
              })
            : Promise.resolve([]),
        ]);

      const activeTasks = tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
      const completedTasks = activeTasks.filter((t) => t.status === TaskStatus.DONE).length;
      const overdueTasks = activeTasks.filter(
        (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < today,
      ).length;
      const blockedTasks = activeTasks.filter((t) => t.status === TaskStatus.BLOCKED).length;

      const healthCounts: Record<ProjectHealth, number> = {
        [ProjectHealth.ON_TRACK]: 0,
        [ProjectHealth.AT_RISK]: 0,
        [ProjectHealth.CRITICAL]: 0,
      };
      for (const p of projects) {
        const pt = activeTasks.filter((t) => t.projectId === p.id);
        const pm = milestones.filter((m) => m.projectId === p.id);
        const res = computeProjectHealth({
          totalTasks: pt.length,
          overdueTasks: pt.filter(
            (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < today,
          ).length,
          blockedTasks: pt.filter((t) => t.status === TaskStatus.BLOCKED).length,
          missedMilestones: pm.filter(
            (m) =>
              m.status === MilestoneStatus.MISSED ||
              (m.status !== MilestoneStatus.COMPLETED && m.dueDate < today),
          ).length,
        });
        healthCounts[res.health]++;
      }

      const statusBreakdown: Record<string, number> = {};
      for (const t of activeTasks) {
        statusBreakdown[t.status] = (statusBreakdown[t.status] ?? 0) + 1;
      }

      return {
        memberCount,
        pendingInvitationCount: pendingInvites,
        projectCount: projects.length,
        activeProjectCount: projects.filter((p) => p.status === ProjectStatus.ACTIVE).length,
        taskCount: activeTasks.length,
        completedTaskCount: completedTasks,
        overdueTaskCount: overdueTasks,
        blockedTaskCount: blockedTasks,
        completionRatePercent:
          activeTasks.length > 0 ? Math.round((completedTasks / activeTasks.length) * 100) : 0,
        healthBreakdown: healthCounts,
        statusBreakdown,
        upcomingMilestones: milestones
          .filter((m) => m.status !== MilestoneStatus.COMPLETED && m.dueDate <= next14)
          .slice(0, 6)
          .map((m) => ({
            id: m.id,
            title: m.title,
            status: m.status,
            dueDate: m.dueDate.toISOString().slice(0, 10),
            projectKey: m.project.key,
            projectName: m.project.name,
            overdue: m.dueDate < today,
          })),
        recentActivity: recentActivity.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          actorName: a.actor?.fullName ?? 'System',
          projectKey: a.project?.key ?? null,
          createdAt: a.createdAt.toISOString(),
        })),
      };
    });
  }

  async getProjectReport(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    const access = await this.access.assertAccess(org, user.id, projectId, [
      Permission.REPORT_READ,
    ]);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const data = await this.prisma.runInContext(
      { organizationId: org.organizationId },
      async (tx) => {
        const [project, tasks, milestones, sprints] = await Promise.all([
          tx.project.findFirstOrThrow({
            where: { id: projectId, organizationId: org.organizationId },
            include: { manager: { select: { fullName: true, email: true } } },
          }),
          tx.task.findMany({
            where: {
              projectId,
              deletedAt: null,
              ...(access.isViewer ? { isInternal: false } : {}),
            },
            select: {
              taskKey: true,
              title: true,
              status: true,
              priority: true,
              dueDate: true,
              estimatedHours: true,
              actualHours: true,
              storyPoints: true,
            },
          }),
          tx.milestone.findMany({ where: { projectId }, orderBy: { dueDate: 'asc' } }),
          tx.sprint.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } }),
        ]);

        const activeTasks = tasks.filter((t) => t.status !== TaskStatus.CANCELLED);
        const completedTasks = activeTasks.filter((t) => t.status === TaskStatus.DONE);
        const overdueTasks = activeTasks.filter(
          (t) => t.status !== TaskStatus.DONE && t.dueDate && t.dueDate < today,
        );
        const blockedTasks = activeTasks.filter((t) => t.status === TaskStatus.BLOCKED);
        const missedMilestones = milestones.filter(
          (m) => m.status !== MilestoneStatus.COMPLETED && m.dueDate < today,
        );

        const health = computeProjectHealth({
          totalTasks: activeTasks.length,
          overdueTasks: overdueTasks.length,
          blockedTasks: blockedTasks.length,
          missedMilestones: missedMilestones.length,
        });

        const byStatus: Record<string, number> = {};
        const byPriority: Record<string, number> = {};
        for (const t of activeTasks) {
          byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
          byPriority[t.priority] = (byPriority[t.priority] ?? 0) + 1;
        }

        return {
          generatedAt: new Date().toISOString(),
          project: {
            id: project.id,
            key: project.key,
            name: project.name,
            status: project.status,
            priority: project.priority,
            manager: project.manager.fullName,
            startDate: project.startDate?.toISOString().slice(0, 10) ?? null,
            endDate: project.endDate?.toISOString().slice(0, 10) ?? null,
          },
          health: health.health,
          healthReasons: health.reasons,
          kpis: {
            totalTasks: activeTasks.length,
            completedTasks: completedTasks.length,
            completionRatePercent:
              activeTasks.length > 0
                ? Math.round((completedTasks.length / activeTasks.length) * 100)
                : 0,
            overdueTasks: overdueTasks.length,
            blockedTasks: blockedTasks.length,
            estimatedHours: Number(
              activeTasks.reduce((s, t) => s + Number(t.estimatedHours), 0).toFixed(1),
            ),
            actualHours: Number(
              activeTasks.reduce((s, t) => s + Number(t.actualHours), 0).toFixed(1),
            ),
            milestonesTotal: milestones.length,
            milestonesCompleted: milestones.filter((m) => m.status === MilestoneStatus.COMPLETED)
              .length,
          },
          statusDistribution: byStatus,
          priorityDistribution: byPriority,
          overdueTaskList: overdueTasks.map((t) => ({
            taskKey: t.taskKey,
            title: t.title,
            priority: t.priority,
            dueDate: t.dueDate!.toISOString().slice(0, 10),
          })),
          sprintPerformance: sprints.map((s) => ({
            name: s.name,
            status: s.status,
            committedPoints: s.committedPoints,
            completedPoints: s.completedPoints,
          })),
        };
      },
    );

    // Only attach budget data if caller holds budget:read
    const budget = access.permissions.includes(Permission.BUDGET_READ)
      ? await this.budgets.getProjectBudgetSummary(org, user, projectId)
      : null;

    return { ...data, budget };
  }

  async exportProjectReport(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    format: 'csv' | 'markdown',
  ): Promise<{ filename: string; contentType: string; content: string }> {
    const report = await this.getProjectReport(org, user, projectId);

    if (format === 'csv') {
      const lines = [
        'Metric,Value',
        `Project Key,${report.project.key}`,
        `Project Name,"${report.project.name.replaceAll('"', '""')}"`,
        `Status,${report.project.status}`,
        `Health,${report.health}`,
        `Total Tasks,${report.kpis.totalTasks}`,
        `Completed Tasks,${report.kpis.completedTasks}`,
        `Completion Rate %,${report.kpis.completionRatePercent}`,
        `Overdue Tasks,${report.kpis.overdueTasks}`,
        `Blocked Tasks,${report.kpis.blockedTasks}`,
        `Estimated Hours,${report.kpis.estimatedHours}`,
        `Actual Hours,${report.kpis.actualHours}`,
        `Milestones Completed,${report.kpis.milestonesCompleted}/${report.kpis.milestonesTotal}`,
      ];
      if (report.budget) {
        lines.push(`Total Budget (${report.budget.currency}),${report.budget.totalBudget}`);
        lines.push(`Actual Cost (${report.budget.currency}),${report.budget.totalActualCost}`);
        lines.push(`Budget Utilization %,${report.budget.utilizationPercent}`);
      }
      return {
        filename: `${report.project.key.toLowerCase()}-report.csv`,
        contentType: 'text/csv; charset=utf-8',
        content: lines.join('\n'),
      };
    }

    const md = [
      `# Project Status Report — ${report.project.name} (${report.project.key})`,
      ``,
      `- **Generated:** ${report.generatedAt}`,
      `- **Status:** ${report.project.status} | **Health:** ${report.health}`,
      `- **Manager:** ${report.project.manager}`,
      `- **Completion:** ${report.kpis.completedTasks}/${report.kpis.totalTasks} tasks (${report.kpis.completionRatePercent}%)`,
      `- **Overdue / Blocked:** ${report.kpis.overdueTasks} overdue, ${report.kpis.blockedTasks} blocked`,
      `- **Effort:** ${report.kpis.actualHours}h logged / ${report.kpis.estimatedHours}h estimated`,
      `- **Milestones:** ${report.kpis.milestonesCompleted}/${report.kpis.milestonesTotal} completed`,
      ...(report.budget
        ? [
            `- **Budget:** ${report.budget.currency} ${report.budget.totalActualCost} / ${report.budget.totalBudget} (${report.budget.utilizationPercent}% utilized)`,
          ]
        : []),
      ``,
      `## Health Factors`,
      ...report.healthReasons.map((r) => `- ${r}`),
      ``,
      `## Overdue Tasks`,
      ...(report.overdueTaskList.length
        ? report.overdueTaskList.map(
            (t) => `- **${t.taskKey}** (${t.priority}) — ${t.title} *(due ${t.dueDate})*`,
          )
        : ['- None']),
      ``,
      `## Sprint Performance`,
      ...(report.sprintPerformance.length
        ? report.sprintPerformance.map(
            (s) => `- **${s.name}** (${s.status}): ${s.completedPoints}/${s.committedPoints} pts`,
          )
        : ['- No sprints yet']),
    ].join('\n');

    return {
      filename: `${report.project.key.toLowerCase()}-report.md`,
      contentType: 'text/markdown; charset=utf-8',
      content: md,
    };
  }
}
