import { Body, Controller, Get, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Permission } from '@projectpilot/shared-types';
import {
  CorrelationId,
  CurrentOrg,
  CurrentUser,
  RequirePermissions,
  RequireSuperAdmin,
  SkipOrgScope,
} from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import {
  ActiveOrgContext,
  AuthenticatedUser,
  RequestWithContext,
} from '../common/types/request-context';
import { CreateOrganizationDto, UpdateOrganizationDto } from './dto/organizations.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  @SkipOrgScope()
  @ApiOperation({ summary: 'List organizations the authenticated user belongs to' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationsService.listForUser(user.id);
  }

  @Post()
  @SkipOrgScope()
  @ApiOperation({ summary: 'Create a new organization (creator becomes Organization Admin)' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateOrganizationDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.organizationsService.create(user.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }

  @Get('current')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @ApiOperation({ summary: 'Get active organization profile, counts, and effective permissions' })
  getCurrent(@CurrentOrg() org: ActiveOrgContext) {
    return this.organizationsService.getCurrent(org);
  }

  @Patch('current')
  @ApiHeader({ name: 'X-Organization-Id', required: true })
  @RequirePermissions(Permission.ORG_SETTINGS_UPDATE)
  @ApiOperation({ summary: 'Update active organization settings (Org Admin only)' })
  updateCurrent(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrganizationDto,
    @Req() req: RequestWithContext,
    @CorrelationId() correlationId: string,
  ) {
    return this.organizationsService.updateCurrent(org, user.id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId,
    });
  }
}

@ApiTags('Platform Admin')
@ApiBearerAuth()
@Controller('admin/organizations')
export class AdminOrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  @RequireSuperAdmin()
  @ApiOperation({ summary: 'List all organizations on the platform (Super Admin only, audited)' })
  listAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
    @CorrelationId() correlationId: string,
  ) {
    return this.organizationsService.listAllForPlatformAdmin(user.id, query, correlationId);
  }
}
