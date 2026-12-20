import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogDto, PaginatedResponse } from '@projectpilot/shared-types';
import { buildPaginationMeta, PaginationQueryDto } from '../common/dto/pagination.dto';
import { PrismaService, PrismaTx } from '../database/prisma.service';

export interface RecordAuditParams {
  organizationId?: string | null;
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  correlationId?: string | null;
  changes?: Record<string, unknown> | null;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams, tx?: PrismaTx): Promise<void> {
    const write = async (client: PrismaTx) => {
      await client.auditLog.create({
        data: {
          organizationId: params.organizationId ?? null,
          actorId: params.actorId ?? null,
          action: params.action,
          targetType: params.targetType,
          targetId: params.targetId ?? null,
          ipAddress: params.ipAddress ?? null,
          userAgent: params.userAgent ? params.userAgent.slice(0, 500) : null,
          correlationId: params.correlationId ?? null,
          changesJson: (params.changes ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
      });
    };

    if (tx) {
      await write(tx);
      return;
    }

    await this.prisma.runInContext(
      { organizationId: params.organizationId ?? null, userId: params.actorId ?? null },
      write,
    );
  }

  async findForOrganization(
    organizationId: string,
    query: PaginationQueryDto & { action?: string },
  ): Promise<PaginatedResponse<AuditLogDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.AuditLogWhereInput = {
      organizationId,
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.search
        ? {
            OR: [
              { action: { contains: query.search, mode: 'insensitive' } },
              { targetType: { contains: query.search, mode: 'insensitive' } },
              { actor: { email: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.runInContext({ organizationId }, async (tx) =>
      Promise.all([
        tx.auditLog.findMany({
          where,
          skip,
          take: query.limit,
          orderBy: { createdAt: query.sortOrder },
          include: {
            actor: { select: { id: true, fullName: true, email: true } },
          },
        }),
        tx.auditLog.count({ where }),
      ]),
    );

    return {
      data: rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        ipAddress: row.ipAddress,
        correlationId: row.correlationId,
        changesJson: (row.changesJson as Record<string, unknown> | null) ?? null,
        createdAt: row.createdAt.toISOString(),
        actor: row.actor,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async findAllPlatform(
    actorId: string,
    query: PaginationQueryDto & { action?: string },
    correlationId: string,
  ): Promise<PaginatedResponse<AuditLogDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
    };

    const [rows, total] = await this.prisma.runAsSystem(
      'super_admin:audit_logs:read',
      async (tx) => {
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'platform.audit.viewed',
            targetType: 'audit_logs',
            correlationId,
          },
        });
        return Promise.all([
          tx.auditLog.findMany({
            where,
            skip,
            take: query.limit,
            orderBy: { createdAt: query.sortOrder },
            include: {
              actor: { select: { id: true, fullName: true, email: true } },
            },
          }),
          tx.auditLog.count({ where }),
        ]);
      },
    );

    return {
      data: rows.map((row) => ({
        id: row.id,
        organizationId: row.organizationId,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        ipAddress: row.ipAddress,
        correlationId: row.correlationId,
        changesJson: (row.changesJson as Record<string, unknown> | null) ?? null,
        createdAt: row.createdAt.toISOString(),
        actor: row.actor,
      })),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }
}
