import { Module } from '@nestjs/common';
import { AgileModule } from '../agile/agile.module';
import { AttachmentsModule } from '../attachments/attachments.module';
import { ReportsModule } from '../reports/reports.module';
import { TasksModule } from '../tasks/tasks.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { RagService } from './rag/rag.service';
import { AiToolsService } from './tools/ai-tools.service';

@Module({
  imports: [TasksModule, AgileModule, ReportsModule, AttachmentsModule],
  controllers: [AiController],
  providers: [ProviderRegistryService, RagService, AiToolsService, AiService],
  exports: [ProviderRegistryService, RagService, AiToolsService, AiService],
})
export class AiModule {}
