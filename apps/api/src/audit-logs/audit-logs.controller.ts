import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Permission } from '@projectpilot/shared-types';
import {
  CorrelationId,
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
  RequireSuperAdmin,
} from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { AuditLogsService } from './audit-logs.service';

export class AuditLogQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller()
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get('audit-logs')
  @RequirePermissions(Permission.ORG_AUDIT_READ)
  @ApiOperation({ summary: 'List paginated audit logs for the active organization' })
  listOrgAuditLogs(@CurrentOrg() org: ActiveOrgContext, @Query() query: AuditLogQueryDto) {
    return this.auditLogsService.findForOrganization(org.organizationId, query);
  }

  @Get('admin/audit-logs')
  @RequireSuperAdmin()
  @ApiOperation({ summary: 'List platform-wide audit logs (Super Admin only, audited)' })
  listPlatformAuditLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: AuditLogQueryDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.auditLogsService.findAllPlatform(user.id, query, correlationId);
  }
}
