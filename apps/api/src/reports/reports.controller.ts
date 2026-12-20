import { Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentOrg, CurrentUser } from '../common/decorators/auth.decorators';
import { ActiveOrgContext, AuthenticatedUser } from '../common/types/request-context';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@ApiHeader({ name: 'X-Organization-Id', required: true })
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Real-data organization overview dashboard KPIs' })
  overview(@CurrentOrg() org: ActiveOrgContext, @CurrentUser() user: AuthenticatedUser) {
    return this.reportsService.getOverview(org, user);
  }

  @Get('projects/:projectId/summary')
  @ApiOperation({
    summary: 'Project progress, health, overdue, sprint, and optional budget report',
  })
  projectReport(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
  ) {
    return this.reportsService.getProjectReport(org, user, projectId);
  }

  @Get('projects/:projectId/export')
  @ApiOperation({ summary: 'Export project status report as CSV or Markdown' })
  async exportReport(
    @CurrentOrg() org: ActiveOrgContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('projectId', new ParseUUIDPipe()) projectId: string,
    @Query('format') format: string = 'markdown',
    @Res() res: Response,
  ): Promise<void> {
    const mode = format === 'csv' ? 'csv' : 'markdown';
    const file = await this.reportsService.exportProjectReport(org, user, projectId, mode);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.content);
  }
}
