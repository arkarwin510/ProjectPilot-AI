import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberStatus } from '@projectpilot/shared-types';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../database/prisma.service';

export class CreateTeamDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsUUID()
  leadUserId?: string;
}

export class UpdateTeamDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsUUID()
  leadUserId?: string | null;
}

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string) {
    return this.prisma.runInContext({ organizationId }, async (tx) => {
      const teams = await tx.team.findMany({
        where: { organizationId },
        orderBy: { name: 'asc' },
        include: {
          lead: { select: { id: true, fullName: true, email: true } },
          members: {
            include: {
              user: { select: { id: true, fullName: true, email: true, jobTitle: true } },
            },
          },
          _count: { select: { projects: true } },
        },
      });
      return teams.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        lead: t.lead,
        projectCount: t._count.projects,
        members: t.members.map((m) => ({
          id: m.id,
          userId: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          jobTitle: m.user.jobTitle,
        })),
        createdAt: t.createdAt.toISOString(),
      }));
    });
  }

  async create(organizationId: string, dto: CreateTeamDto) {
    return this.prisma.runInContext({ organizationId }, async (tx) => {
      const dup = await tx.team.findFirst({ where: { organizationId, name: dto.name.trim() } });
      if (dup) throw new ConflictException('A team with this name already exists.');

      if (dto.leadUserId) {
        const member = await tx.organizationMember.findFirst({
          where: { organizationId, userId: dto.leadUserId, status: MemberStatus.ACTIVE },
        });
        if (!member) throw new BadRequestException('Team lead must be an active org member.');
      }

      const team = await tx.team.create({
        data: {
          organizationId,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
          leadUserId: dto.leadUserId ?? null,
        },
      });
      if (dto.leadUserId) {
        await tx.teamMember.create({
          data: { organizationId, teamId: team.id, userId: dto.leadUserId },
        });
      }
      return team;
    });
  }

  async update(organizationId: string, teamId: string, dto: UpdateTeamDto) {
    return this.prisma.runInContext({ organizationId }, async (tx) => {
      const existing = await tx.team.findFirst({ where: { id: teamId, organizationId } });
      if (!existing) throw new NotFoundException('Team not found.');

      return tx.team.update({
        where: { id: teamId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
          ...(dto.leadUserId !== undefined ? { leadUserId: dto.leadUserId } : {}),
        },
      });
    });
  }

  async remove(organizationId: string, teamId: string): Promise<void> {
    await this.prisma.runInContext({ organizationId }, async (tx) => {
      const existing = await tx.team.findFirst({ where: { id: teamId, organizationId } });
      if (!existing) throw new NotFoundException('Team not found.');
      await tx.team.delete({ where: { id: teamId } });
    });
  }

  async addMember(organizationId: string, teamId: string, userId: string) {
    return this.prisma.runInContext({ organizationId }, async (tx) => {
      const team = await tx.team.findFirst({ where: { id: teamId, organizationId } });
      if (!team) throw new NotFoundException('Team not found.');

      const orgMember = await tx.organizationMember.findFirst({
        where: { organizationId, userId, status: MemberStatus.ACTIVE },
      });
      if (!orgMember) throw new BadRequestException('User must be an active organization member.');

      return tx.teamMember.upsert({
        where: { teamId_userId: { teamId, userId } },
        update: {},
        create: { organizationId, teamId, userId },
      });
    });
  }

  async removeMember(organizationId: string, teamId: string, userId: string): Promise<void> {
    await this.prisma.runInContext({ organizationId }, async (tx) => {
      await tx.teamMember.deleteMany({ where: { organizationId, teamId, userId } });
    });
  }
}
