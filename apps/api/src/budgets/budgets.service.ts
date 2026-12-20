import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Permission } from '@projectpilot/shared-types';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { PrismaService } from '../database/prisma.service';
import { ProjectAccessService } from '../projects/project-access.service';

export class UpsertBudgetDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalBudget!: number;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{3}$/)
  currency?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  contingencyPercent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(100)
  warningThresholdPercent?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CreateBudgetLineItemDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  category!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  label!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  estimatedAmount!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualNonLaborAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class CreateTimeEntryDto {
  @IsDateString()
  workDate!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.25)
  @Max(24)
  hours!: number;

  @IsOptional()
  @IsBoolean()
  isBillable?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
  ) {}

  async getProjectBudgetSummary(org: ActiveOrgContext, user: AuthenticatedUser, projectId: string) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.BUDGET_READ]);

    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const [budget, timeEntries, tasks] = await Promise.all([
        tx.projectBudget.findFirst({
          where: { projectId, organizationId: org.organizationId },
          include: { lineItems: { orderBy: { createdAt: 'asc' } } },
        }),
        tx.timeEntry.findMany({
          where: { projectId, organizationId: org.organizationId },
          select: { hours: true, isBillable: true, hourlyRateSnapshot: true },
        }),
        tx.task.findMany({
          where: { projectId, organizationId: org.organizationId, deletedAt: null },
          select: {
            estimatedHours: true,
            actualHours: true,
            assignees: { select: { userId: true } },
          },
        }),
      ]);

      const memberRates = await tx.organizationMember.findMany({
        where: { organizationId: org.organizationId },
        select: { userId: true, hourlyCostRate: true },
      });
      const rateMap = new Map(
        memberRates.map((m) => [m.userId, m.hourlyCostRate ? Number(m.hourlyCostRate) : 0]),
      );

      const actualLaborCost = timeEntries
        .filter((e) => e.isBillable)
        .reduce((sum, e) => sum + Number(e.hours) * Number(e.hourlyRateSnapshot ?? 0), 0);
      const actualLoggedHours = timeEntries.reduce((sum, e) => sum + Number(e.hours), 0);

      const estimatedLaborCost = tasks.reduce((sum, t) => {
        const assignees = t.assignees;
        const avgRate =
          assignees.length > 0
            ? assignees.reduce((r, a) => r + (rateMap.get(a.userId) ?? 0), 0) / assignees.length
            : 100;
        return sum + Number(t.estimatedHours) * avgRate;
      }, 0);

      const lineItemsEstimated = budget
        ? budget.lineItems.reduce((s, li) => s + Number(li.estimatedAmount), 0)
        : 0;
      const actualNonLaborCost = budget
        ? budget.lineItems.reduce((s, li) => s + Number(li.actualNonLaborAmount), 0)
        : 0;

      const totalBudget = budget ? Number(budget.totalBudget) : 0;
      const totalActualCost = Number((actualLaborCost + actualNonLaborCost).toFixed(2));
      const totalEstimatedCost = Number((estimatedLaborCost + actualNonLaborCost).toFixed(2));
      const utilizationPercent =
        totalBudget > 0 ? Math.round((totalActualCost / totalBudget) * 100) : 0;
      const warningThreshold = budget?.warningThresholdPercent ?? 80;

      return {
        configured: budget !== null,
        budgetId: budget?.id ?? null,
        currency: budget?.currency ?? 'USD',
        totalBudget,
        contingencyPercent: budget ? Number(budget.contingencyPercent) : 0,
        warningThresholdPercent: warningThreshold,
        notes: budget?.notes ?? null,
        estimatedLaborCost: Number(estimatedLaborCost.toFixed(2)),
        estimatedLineItemsTotal: Number(lineItemsEstimated.toFixed(2)),
        totalEstimatedCost,
        actualLaborCost: Number(actualLaborCost.toFixed(2)),
        actualNonLaborCost: Number(actualNonLaborCost.toFixed(2)),
        totalActualCost,
        actualLoggedHours: Number(actualLoggedHours.toFixed(2)),
        remainingBudget: Number((totalBudget - totalActualCost).toFixed(2)),
        utilizationPercent,
        alertLevel:
          totalBudget > 0 && utilizationPercent >= 100
            ? 'CRITICAL'
            : totalBudget > 0 && utilizationPercent >= warningThreshold
              ? 'WARNING'
              : 'NORMAL',
        lineItems: (budget?.lineItems ?? []).map((li) => ({
          id: li.id,
          category: li.category,
          label: li.label,
          estimatedAmount: Number(li.estimatedAmount),
          actualNonLaborAmount: Number(li.actualNonLaborAmount),
          notes: li.notes,
        })),
      };
    });
  }

  async upsertBudget(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: UpsertBudgetDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.BUDGET_MANAGE]);
    await this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) =>
      tx.projectBudget.upsert({
        where: { projectId },
        update: {
          totalBudget: dto.totalBudget,
          ...(dto.currency ? { currency: dto.currency } : {}),
          ...(dto.contingencyPercent !== undefined
            ? { contingencyPercent: dto.contingencyPercent }
            : {}),
          ...(dto.warningThresholdPercent !== undefined
            ? { warningThresholdPercent: dto.warningThresholdPercent }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
        },
        create: {
          organizationId: org.organizationId,
          projectId,
          totalBudget: dto.totalBudget,
          currency: dto.currency ?? 'USD',
          contingencyPercent: dto.contingencyPercent ?? 10,
          warningThresholdPercent: dto.warningThresholdPercent ?? 80,
          notes: dto.notes?.trim() || null,
        },
      }),
    );
    return this.getProjectBudgetSummary(org, user, projectId);
  }

  async addLineItem(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    projectId: string,
    dto: CreateBudgetLineItemDto,
  ) {
    await this.access.assertAccess(org, user.id, projectId, [Permission.BUDGET_MANAGE]);
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const budget = await tx.projectBudget.findFirst({
        where: { projectId, organizationId: org.organizationId },
      });
      if (!budget) {
        throw new BadRequestException('Configure the project budget before adding line items.');
      }
      return tx.budgetLineItem.create({
        data: {
          organizationId: org.organizationId,
          budgetId: budget.id,
          category: dto.category.trim(),
          label: dto.label.trim(),
          estimatedAmount: dto.estimatedAmount,
          actualNonLaborAmount: dto.actualNonLaborAmount ?? 0,
          notes: dto.notes?.trim() || null,
        },
      });
    });
  }

  async logTime(
    org: ActiveOrgContext,
    user: AuthenticatedUser,
    taskId: string,
    dto: CreateTimeEntryDto,
  ) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      await this.access.assertAccess(
        org,
        user.id,
        task.projectId,
        [Permission.TIME_ENTRY_CREATE],
        tx,
      );

      // Freeze member's current hourly cost rate so historical costs stay accurate
      const membership = await tx.organizationMember.findFirst({
        where: { organizationId: org.organizationId, userId: user.id },
        select: { hourlyCostRate: true },
      });

      const entry = await tx.timeEntry.create({
        data: {
          organizationId: org.organizationId,
          projectId: task.projectId,
          taskId,
          userId: user.id,
          workDate: new Date(dto.workDate),
          hours: dto.hours,
          isBillable: dto.isBillable ?? true,
          hourlyRateSnapshot: membership?.hourlyCostRate ?? null,
          note: dto.note?.trim() || null,
        },
      });

      const agg = await tx.timeEntry.aggregate({
        where: { taskId },
        _sum: { hours: true },
      });
      await tx.task.update({
        where: { id: taskId },
        data: { actualHours: agg._sum.hours ?? 0 },
      });

      return {
        id: entry.id,
        workDate: entry.workDate.toISOString().slice(0, 10),
        hours: Number(entry.hours),
        isBillable: entry.isBillable,
        note: entry.note,
        // Never expose cost rate to Developers/Viewers
      };
    });
  }

  async listTaskTimeEntries(org: ActiveOrgContext, user: AuthenticatedUser, taskId: string) {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, organizationId: org.organizationId, deletedAt: null },
      });
      if (!task) throw new NotFoundException('Task not found.');
      const access = await this.access.assertAccess(
        org,
        user.id,
        task.projectId,
        [Permission.TASK_READ],
        tx,
      );
      const canSeeAll = access.permissions.includes(Permission.TIME_ENTRY_READ_ALL);

      const entries = await tx.timeEntry.findMany({
        where: {
          taskId,
          organizationId: org.organizationId,
          ...(canSeeAll ? {} : { userId: user.id }),
        },
        orderBy: { workDate: 'desc' },
        include: { user: { select: { id: true, fullName: true } } },
      });

      return entries.map((e) => ({
        id: e.id,
        user: e.user,
        workDate: e.workDate.toISOString().slice(0, 10),
        hours: Number(e.hours),
        isBillable: e.isBillable,
        note: e.note,
      }));
    });
  }
}
