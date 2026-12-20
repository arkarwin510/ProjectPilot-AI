import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService, PrismaTx } from '../database/prisma.service';

export interface RecordActivityParams {
  organizationId: string;
  projectId?: string | null;
  actorId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async recordActivity(params: RecordActivityParams, tx?: PrismaTx): Promise<void> {
    const run = async (client: PrismaTx) => {
      await client.activityLog.create({
        data: {
          organizationId: params.organizationId,
          projectId: params.projectId ?? null,
          actorId: params.actorId ?? null,
          entityType: params.entityType,
          entityId: params.entityId,
          action: params.action,
          metadataJson: (params.metadata ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
      });
    };
    if (tx) {
      await run(tx);
      return;
    }
    await this.prisma.runInContext({ organizationId: params.organizationId }, run);
  }

  async notify(
    params: {
      organizationId: string;
      userId: string;
      type: string;
      title: string;
      body: string;
      entityType?: string;
      entityId?: string;
    },
    tx?: PrismaTx,
  ): Promise<void> {
    const run = async (client: PrismaTx) => {
      await client.notification.create({
        data: {
          organizationId: params.organizationId,
          userId: params.userId,
          type: params.type,
          title: params.title.slice(0, 200),
          body: params.body,
          entityType: params.entityType ?? null,
          entityId: params.entityId ?? null,
        },
      });
    };
    if (tx) {
      await run(tx);
      return;
    }
    await this.prisma.runInContext({ organizationId: params.organizationId }, run);
  }

  async listForUser(organizationId: string, userId: string, unreadOnly = false) {
    return this.prisma.runInContext({ organizationId }, async (tx) => {
      const [items, unreadCount] = await Promise.all([
        tx.notification.findMany({
          where: {
            organizationId,
            userId,
            ...(unreadOnly ? { readAt: null } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        tx.notification.count({ where: { organizationId, userId, readAt: null } }),
      ]);
      return {
        data: items.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          entityType: n.entityType,
          entityId: n.entityId,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
        unreadCount,
      };
    });
  }

  async markRead(organizationId: string, userId: string, id: string): Promise<void> {
    await this.prisma.runInContext({ organizationId }, async (tx) => {
      await tx.notification.updateMany({
        where: { id, organizationId, userId, readAt: null },
        data: { readAt: new Date() },
      });
    });
  }

  async markAllRead(organizationId: string, userId: string): Promise<void> {
    await this.prisma.runInContext({ organizationId }, async (tx) => {
      await tx.notification.updateMany({
        where: { organizationId, userId, readAt: null },
        data: { readAt: new Date() },
      });
    });
  }
}
