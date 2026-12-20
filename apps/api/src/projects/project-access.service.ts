import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  OrgRole,
  Permission,
  resolveRolePermissions,
} from '@projectpilot/shared-types';
import { ActiveOrgContext } from '../common/types/request-context';
import { PrismaService, PrismaTx } from '../database/prisma.service';

export interface ProjectAccessResult {
  projectId: string;
  organizationId: string;
  projectKey: string;
  projectStatus: string;
  effectiveRole: OrgRole;
  permissions: readonly Permission[];
  isViewer: boolean;
}

/**
 * Authoritative project-level RBAC resolver shared by Projects, Tasks, Agile,
 * Budgets, Attachments, Reports, and AI Tools.
 */
@Injectable()
export class ProjectAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAccess(
    org: ActiveOrgContext,
    userId: string,
    projectId: string,
    requiredPermissions: Permission[] = [Permission.PROJECT_READ],
    tx?: PrismaTx,
  ): Promise<ProjectAccessResult> {
    const query = async (client: PrismaTx): Promise<ProjectAccessResult> => {
      const project = await client.project.findFirst({
        where: { id: projectId, organizationId: org.organizationId },
        select: {
          id: true,
          organizationId: true,
          key: true,
          status: true,
          managerId: true,
          members: {
            where: { userId },
            select: { role: true },
          },
          teams: {
            where: { team: { members: { some: { userId } } } },
            select: { id: true },
          },
        },
      });

      // Return 404 for cross-org or nonexistent projects
      if (!project) {
        throw new NotFoundException('Project not found.');
      }

      let effectiveRole: OrgRole | null = null;
      if (org.role === OrgRole.ORG_ADMIN) {
        effectiveRole = OrgRole.ORG_ADMIN;
      } else if (project.members[0]) {
        effectiveRole = project.members[0].role as OrgRole;
      } else if (project.managerId === userId) {
        effectiveRole = OrgRole.PROJECT_MANAGER;
      } else if (project.teams.length > 0) {
        effectiveRole = org.role;
      }

      if (!effectiveRole) {
        throw new NotFoundException('Project not found or access denied.');
      }

      const permissions = resolveRolePermissions(effectiveRole);
      const missing = requiredPermissions.filter((p) => !permissions.includes(p));
      if (missing.length > 0) {
        throw new ForbiddenException(
          `Missing required project permission(s): ${missing.join(', ')}`,
        );
      }

      return {
        projectId: project.id,
        organizationId: project.organizationId,
        projectKey: project.key,
        projectStatus: project.status,
        effectiveRole,
        permissions,
        isViewer: effectiveRole === OrgRole.VIEWER_CLIENT,
      };
    };

    if (tx) return query(tx);
    return this.prisma.runInContext({ organizationId: org.organizationId }, query);
  }

  async listAccessibleProjectIds(org: ActiveOrgContext, userId: string): Promise<string[]> {
    return this.prisma.runInContext({ organizationId: org.organizationId }, async (tx) => {
      if (org.role === OrgRole.ORG_ADMIN) {
        const all = await tx.project.findMany({
          where: { organizationId: org.organizationId },
          select: { id: true },
        });
        return all.map((p) => p.id);
      }

      const projects = await tx.project.findMany({
        where: {
          organizationId: org.organizationId,
          OR: [
            { managerId: userId },
            { members: { some: { userId } } },
            { teams: { some: { team: { members: { some: { userId } } } } } },
          ],
        },
        select: { id: true },
      });
      return projects.map((p) => p.id);
    });
  }
}
