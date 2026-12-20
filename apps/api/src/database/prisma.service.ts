import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

export type PrismaTx = Prisma.TransactionClient;

export interface RlsContext {
  organizationId?: string | null;
  userId?: string | null;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log:
        process.env.NODE_ENV === 'development'
          ? ['warn', 'error']
          : ['error'],
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Executes database work inside a transaction with PostgreSQL RLS variables
   * scoped locally to the transaction (`set_config(..., true)`).
   * Safe for connection pooling / PgBouncer.
   */
  async runInContext<T>(ctx: RlsContext, fn: (tx: PrismaTx) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      if (ctx.organizationId) {
        await tx.$executeRaw`SELECT set_config('app.current_org_id', ${ctx.organizationId}, true)`;
      } else {
        await tx.$executeRaw`SELECT set_config('app.current_org_id', '', true)`;
      }

      if (ctx.userId) {
        await tx.$executeRaw`SELECT set_config('app.current_user_id', ${ctx.userId}, true)`;
      } else {
        await tx.$executeRaw`SELECT set_config('app.current_user_id', '', true)`;
      }

      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'off', true)`;
      return fn(tx);
    });
  }

  /**
   * Audited system-level escape hatch used ONLY for:
   *  - Looking up an invitation by hashed token before org membership exists
   *  - Explicit Super Admin platform endpoints (must write an AuditLog)
   *  - Background outbox polling
   */
  async runAsSystem<T>(reason: string, fn: (tx: PrismaTx) => Promise<T>): Promise<T> {
    this.logger.debug(`RLS system bypass invoked: ${reason}`);
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.bypass_rls', 'on', true)`;
      return fn(tx);
    });
  }
}
