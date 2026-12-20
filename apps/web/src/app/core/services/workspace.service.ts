import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { OrgRole, Priority, ProjectStatus, TaskStatus, TaskType } from '../models/contracts';

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly http = inject(HttpClient);

  // Overview & Reports
  getOverview(): Observable<any> {
    return this.http.get('/api/v1/reports/overview');
  }
  getProjectReport(projectId: string): Observable<any> {
    return this.http.get(`/api/v1/reports/projects/${projectId}/summary`);
  }
  exportProjectReport(projectId: string, format: 'csv' | 'markdown'): Observable<Blob> {
    return this.http.get(`/api/v1/reports/projects/${projectId}/export?format=${format}`, {
      responseType: 'blob',
    });
  }

  // Notifications
  getNotifications(): Observable<{ data: any[]; unreadCount: number }> {
    return this.http.get<{ data: any[]; unreadCount: number }>('/api/v1/notifications');
  }
  markNotificationRead(id: string): Observable<void> {
    return this.http.patch<void>(`/api/v1/notifications/${id}/read`, {});
  }
  markAllNotificationsRead(): Observable<void> {
    return this.http.post<void>('/api/v1/notifications/read-all', {});
  }

  // Teams & Workload
  listTeams(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/teams');
  }
  createTeam(payload: {
    name: string;
    description?: string;
    leadUserId?: string;
  }): Observable<any> {
    return this.http.post('/api/v1/teams', payload);
  }
  deleteTeam(teamId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/teams/${teamId}`);
  }
  addTeamMember(teamId: string, userId: string): Observable<any> {
    return this.http.post(`/api/v1/teams/${teamId}/members/${userId}`, {});
  }
  removeTeamMember(teamId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/teams/${teamId}/members/${userId}`);
  }
  getWorkload(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/reports/workload');
  }

  // Projects & Milestones
  listProjects(params?: {
    search?: string;
    status?: string;
    limit?: number;
  }): Observable<{ data: any[]; meta: any }> {
    let p = new HttpParams().set('limit', String(params?.limit ?? 50));
    if (params?.search) p = p.set('search', params.search);
    if (params?.status) p = p.set('status', params.status);
    return this.http.get<{ data: any[]; meta: any }>('/api/v1/projects', { params: p });
  }
  createProject(payload: any): Observable<any> {
    return this.http.post('/api/v1/projects', payload);
  }
  getProject(id: string): Observable<any> {
    return this.http.get(`/api/v1/projects/${id}`);
  }
  updateProject(id: string, payload: any): Observable<any> {
    return this.http.patch(`/api/v1/projects/${id}`, payload);
  }
  transitionProject(id: string, status: ProjectStatus): Observable<any> {
    return this.http.post(`/api/v1/projects/${id}/transition`, { status });
  }
  addProjectMember(projectId: string, userId: string, role: OrgRole): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/members`, { userId, role });
  }
  removeProjectMember(projectId: string, userId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/projects/${projectId}/members/${userId}`);
  }
  getProjectActivity(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/activity`);
  }
  createMilestone(
    projectId: string,
    payload: { title: string; dueDate: string; description?: string },
  ): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/milestones`, payload);
  }
  updateMilestone(id: string, payload: any): Observable<any> {
    return this.http.patch(`/api/v1/milestones/${id}`, payload);
  }
  deleteMilestone(id: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/milestones/${id}`);
  }
  createDeliverable(projectId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/deliverables`, payload);
  }
  updateDeliverable(id: string, payload: any): Observable<any> {
    return this.http.patch(`/api/v1/deliverables/${id}`, payload);
  }

  // Tasks, Dependencies & Collaboration
  listMyTasks(params?: {
    status?: string;
    overdue?: boolean;
  }): Observable<{ data: any[]; meta: any }> {
    let p = new HttpParams().set('limit', '100');
    if (params?.status) p = p.set('status', params.status);
    if (params?.overdue) p = p.set('overdue', 'true');
    return this.http.get<{ data: any[]; meta: any }>('/api/v1/tasks/my', { params: p });
  }
  listProjectTasks(projectId: string, search?: string): Observable<{ data: any[]; meta: any }> {
    let p = new HttpParams().set('limit', '100');
    if (search) p = p.set('search', search);
    return this.http.get<{ data: any[]; meta: any }>(`/api/v1/projects/${projectId}/tasks`, {
      params: p,
    });
  }
  createTask(
    projectId: string,
    payload: {
      title: string;
      description?: string;
      type?: TaskType;
      status?: TaskStatus;
      priority?: Priority;
      dueDate?: string;
      estimatedHours?: number;
      storyPoints?: number;
      parentTaskId?: string;
      milestoneId?: string;
    },
  ): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/tasks`, payload);
  }
  getTask(taskId: string): Observable<any> {
    return this.http.get(`/api/v1/tasks/${taskId}`);
  }
  updateTask(taskId: string, payload: any): Observable<any> {
    return this.http.patch(`/api/v1/tasks/${taskId}`, payload);
  }
  deleteTask(taskId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/tasks/${taskId}`);
  }
  setTaskAssignees(taskId: string, userIds: string[]): Observable<any> {
    return this.http.put(`/api/v1/tasks/${taskId}/assignees`, { userIds });
  }
  addDependency(projectId: string, sourceTaskId: string, targetTaskId: string): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/dependencies`, {
      sourceTaskId,
      targetTaskId,
      type: 'BLOCKS',
    });
  }
  removeDependency(depId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/dependencies/${depId}`);
  }
  addComment(taskId: string, bodyMd: string): Observable<any> {
    return this.http.post(`/api/v1/tasks/${taskId}/comments`, { bodyMd });
  }
  listDiscussions(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/discussions`);
  }
  createDiscussion(projectId: string, payload: { title: string; bodyMd: string }): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/discussions`, payload);
  }
  replyDiscussion(discussionId: string, bodyMd: string): Observable<any> {
    return this.http.post(`/api/v1/discussions/${discussionId}/posts`, { bodyMd });
  }
  listMeetingNotes(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/meeting-notes`);
  }
  createMeetingNote(
    projectId: string,
    payload: { title: string; meetingDate: string; notesMd: string },
  ): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/meeting-notes`, payload);
  }
  addDecision(noteId: string, payload: { title: string; rationale?: string }): Observable<any> {
    return this.http.post(`/api/v1/meeting-notes/${noteId}/decisions`, payload);
  }
  addActionItem(
    noteId: string,
    payload: { description: string; dueDate?: string },
  ): Observable<any> {
    return this.http.post(`/api/v1/meeting-notes/${noteId}/action-items`, payload);
  }
  promoteActionItem(actionItemId: string): Observable<any> {
    return this.http.post(`/api/v1/action-items/${actionItemId}/promote-task`, {});
  }

  // Agile & Timeline
  listEpics(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/epics`);
  }
  createEpic(projectId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/epics`, payload);
  }
  listStories(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/stories`);
  }
  createStory(projectId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/stories`, payload);
  }
  listActiveSprints(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/sprints/active');
  }
  listSprints(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/sprints`);
  }
  createSprint(projectId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/sprints`, payload);
  }
  setSprintTasks(sprintId: string, taskIds: string[]): Observable<any> {
    return this.http.put(`/api/v1/sprints/${sprintId}/tasks`, { taskIds });
  }
  startSprint(sprintId: string): Observable<any> {
    return this.http.post(`/api/v1/sprints/${sprintId}/start`, {});
  }
  completeSprint(sprintId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/sprints/${sprintId}/complete`, payload);
  }
  getVelocity(projectId: string): Observable<any> {
    return this.http.get(`/api/v1/projects/${projectId}/velocity`);
  }
  getTimeline(projectId: string): Observable<any> {
    return this.http.get(`/api/v1/projects/${projectId}/timeline`);
  }
  getRoadmap(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/roadmap');
  }

  // Budgets & Time
  getBudget(projectId: string): Observable<any> {
    return this.http.get(`/api/v1/projects/${projectId}/budget`);
  }
  upsertBudget(projectId: string, payload: any): Observable<any> {
    return this.http.put(`/api/v1/projects/${projectId}/budget`, payload);
  }
  addBudgetLineItem(projectId: string, payload: any): Observable<any> {
    return this.http.post(`/api/v1/projects/${projectId}/budget/items`, payload);
  }
  logTime(
    taskId: string,
    payload: { workDate: string; hours: number; note?: string },
  ): Observable<any> {
    return this.http.post(`/api/v1/tasks/${taskId}/time-entries`, payload);
  }

  // Documents
  listDocuments(projectId: string): Observable<any[]> {
    return this.http.get<any[]>(`/api/v1/projects/${projectId}/documents`);
  }
  uploadDocument(
    projectId: string,
    file: File,
    title: string,
    isInternal = false,
  ): Observable<any> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title);
    fd.append('isInternal', String(isInternal));
    return this.http.post(`/api/v1/projects/${projectId}/documents`, fd);
  }
  deleteDocument(documentId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/documents/${documentId}`);
  }
  indexDocument(documentId: string): Observable<any> {
    return this.http.post(`/api/v1/ai/documents/${documentId}/index`, {});
  }

  // AI
  getAiStatus(): Observable<any> {
    return this.http.get('/api/v1/ai/status');
  }
  generatePlan(payload: any): Observable<any> {
    return this.http.post('/api/v1/ai/plans/generate', payload);
  }
  listPlans(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/ai/plans');
  }
  approvePlan(draftId: string): Observable<any> {
    const headers = new HttpHeaders().set('Idempotency-Key', crypto.randomUUID());
    return this.http.post(`/api/v1/ai/plans/${draftId}/approve`, {}, { headers });
  }
  generateTasks(projectId: string, requirements: string): Observable<any> {
    return this.http.post(`/api/v1/ai/projects/${projectId}/tasks/generate`, { requirements });
  }
  analyzeRisks(projectId: string): Observable<any> {
    return this.http.post(`/api/v1/ai/projects/${projectId}/risks/analyze`, {});
  }
  listConversations(): Observable<any[]> {
    return this.http.get<any[]>('/api/v1/ai/conversations');
  }
  createConversation(projectId?: string, title?: string): Observable<any> {
    return this.http.post('/api/v1/ai/conversations', { projectId: projectId || undefined, title });
  }
  getConversation(id: string): Observable<any> {
    return this.http.get(`/api/v1/ai/conversations/${id}`);
  }
  sendAiMessage(id: string, content: string): Observable<any> {
    return this.http.post(`/api/v1/ai/conversations/${id}/messages`, { content });
  }
  approveAiAction(executionId: string): Observable<any> {
    const headers = new HttpHeaders().set('Idempotency-Key', crypto.randomUUID());
    return this.http.post(`/api/v1/ai/actions/${executionId}/approve`, {}, { headers });
  }
  rejectAiAction(executionId: string): Observable<any> {
    return this.http.post(`/api/v1/ai/actions/${executionId}/reject`, {});
  }
  getAiLogs(): Observable<any> {
    return this.http.get('/api/v1/ai/logs');
  }
}
