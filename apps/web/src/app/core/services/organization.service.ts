import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AIProviderPreference,
  AuditLogDto,
  InvitationDto,
  MemberStatus,
  OrganizationDetailDto,
  OrganizationMemberDto,
  OrgRole,
  PaginatedResponse,
  UserOrganizationMembershipDto,
} from '../models/contracts';

@Injectable({ providedIn: 'root' })
export class OrganizationService {
  private readonly http = inject(HttpClient);

  create(payload: {
    name: string;
    slug?: string;
    description?: string;
    defaultCurrency?: string;
    defaultTimezone?: string;
    weeklyWorkHours?: number;
  }): Observable<OrganizationDetailDto> {
    return this.http.post<OrganizationDetailDto>('/api/v1/organizations', payload);
  }

  getCurrent(): Observable<OrganizationDetailDto> {
    return this.http.get<OrganizationDetailDto>('/api/v1/organizations/current');
  }

  updateCurrent(payload: {
    name?: string;
    description?: string;
    defaultCurrency?: string;
    defaultTimezone?: string;
    weeklyWorkHours?: number;
    aiProvider?: AIProviderPreference;
    aiMonthlyTokenLimit?: number;
  }): Observable<OrganizationDetailDto> {
    return this.http.patch<OrganizationDetailDto>('/api/v1/organizations/current', payload);
  }

  listMembers(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Observable<PaginatedResponse<OrganizationMemberDto>> {
    let httpParams = new HttpParams();
    if (params?.page) httpParams = httpParams.set('page', params.page);
    if (params?.limit) httpParams = httpParams.set('limit', params.limit);
    if (params?.search) httpParams = httpParams.set('search', params.search);
    return this.http.get<PaginatedResponse<OrganizationMemberDto>>('/api/v1/memberships', {
      params: httpParams,
    });
  }

  updateMember(
    memberId: string,
    payload: { role?: OrgRole; status?: MemberStatus; weeklyCapacityHours?: number },
  ): Observable<OrganizationMemberDto> {
    return this.http.patch<OrganizationMemberDto>(`/api/v1/memberships/${memberId}`, payload);
  }

  removeMember(memberId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/memberships/${memberId}`);
  }

  listInvitations(): Observable<InvitationDto[]> {
    return this.http.get<InvitationDto[]>('/api/v1/memberships/invitations');
  }

  inviteMember(email: string, role: OrgRole): Observable<InvitationDto> {
    return this.http.post<InvitationDto>('/api/v1/memberships/invitations', { email, role });
  }

  resendInvitation(invitationId: string): Observable<InvitationDto> {
    return this.http.post<InvitationDto>(
      `/api/v1/memberships/invitations/${invitationId}/resend`,
      {},
    );
  }

  revokeInvitation(invitationId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/memberships/invitations/${invitationId}`);
  }

  acceptInvitation(token: string): Observable<UserOrganizationMembershipDto> {
    return this.http.post<UserOrganizationMembershipDto>('/api/v1/memberships/invitations/accept', {
      token,
    });
  }

  listAuditLogs(page = 1, limit = 25): Observable<PaginatedResponse<AuditLogDto>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<PaginatedResponse<AuditLogDto>>('/api/v1/audit-logs', { params });
  }
}
