import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MemberStatus, OrgRole } from '@projectpilot/shared-types';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

export class InviteMemberDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsEnum(OrgRole)
  role!: OrgRole;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  token!: string;
}

export class UpdateMemberDto {
  @IsOptional()
  @IsEnum(OrgRole)
  role?: OrgRole;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(168)
  weeklyCapacityHours?: number;
}

export class QueryMembersDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(OrgRole)
  role?: OrgRole;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;
}
