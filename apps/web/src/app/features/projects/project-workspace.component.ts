import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import {
  ORG_ROLES,
  OrgRole,
  Priority,
  ProjectStatus,
  TaskStatus,
} from '../../core/models/contracts';
import { OrganizationService } from '../../core/services/organization.service';
import { ToastService } from '../../core/services/toast.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';

type WorkspaceTab =
  'overview' | 'board' | 'agile' | 'timeline' | 'collab' | 'docs' | 'budget' | 'ai' | 'members';

@Component({
  selector: 'pp-project-workspace',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe, BadgeComponent],
  template: `
    @if (project(); as p) {
      <div class="page-header">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <a routerLink="/projects" class="muted" style="font-size:12px;">Projects /</a>
            <span class="mono key-chip">{{ p.key }}</span>
            <h1 class="page-title">{{ p.name }}</h1>
            <pp-badge
              [tone]="
                p.health === 'CRITICAL' ? 'danger' : p.health === 'AT_RISK' ? 'warning' : 'success'
              "
            >
              {{ p.health.replace('_', ' ') }}
            </pp-badge>
            <pp-badge tone="accent">{{ p.status }}</pp-badge>
          </div>
          <p class="page-subtitle">{{ p.description || 'No project description.' }}</p>
        </div>
        @if (hasPerm('project:status:transition')) {
          <select
            class="select"
            style="width:160px;"
            [value]="p.status"
            (change)="transition($event)"
          >
            @for (st of projectStatuses; track st) {
              <option [value]="st">{{ st }}</option>
            }
          </select>
        }
      </div>

      <div class="tabs" role="tablist">
        @for (t of tabs; track t.id) {
          @if (!t.perm || hasPerm(t.perm)) {
            <button
              type="button"
              class="tab"
              [class.active]="tab() === t.id"
              (click)="selectTab(t.id)"
            >
              {{ t.label }}
            </button>
          }
        }
      </div>

      @switch (tab()) {
        @case ('overview') {
          <div class="grid-4" style="margin-bottom:16px;">
            <div class="card stat">
              <span class="muted">Progress</span
              ><strong class="val tabular">{{ p.progressPercent }}%</strong
              ><small class="muted">{{ p.completedTaskCount }}/{{ p.taskCount }} tasks</small>
            </div>
            <div class="card stat">
              <span class="muted">Overdue</span
              ><strong
                class="val tabular"
                [style.color]="
                  p.overdueTaskCount > 0 ? 'var(--status-danger)' : 'var(--status-success)'
                "
                >{{ p.overdueTaskCount }}</strong
              ><small class="muted">Past due date</small>
            </div>
            <div class="card stat">
              <span class="muted">Blocked</span
              ><strong class="val tabular">{{ p.blockedTaskCount }}</strong
              ><small class="muted">Need resolution</small>
            </div>
            <div class="card stat">
              <span class="muted">Logged / Est.</span
              ><strong class="val tabular">{{ p.actualHoursLogged }}h</strong
              ><small class="muted">of {{ p.taskEstimatedHours }}h est.</small>
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:16px;">
            <div class="card">
              <div class="card-header"><h2 class="card-title">Scope & Objectives</h2></div>
              <p class="body-text">{{ p.objectives || 'No objectives defined yet.' }}</p>
              <p class="muted">{{ p.scopeSummary || '' }}</p>
              <div class="health-box">
                <strong>Health factors:</strong>
                <ul style="margin:6px 0 0;padding-left:18px;font-size:12px;">
                  @for (reason of p.healthReasons; track reason) {
                    <li>{{ reason }}</li>
                  }
                </ul>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <h2 class="card-title">Milestones ({{ p.milestones.length }})</h2>
              </div>
              @for (m of p.milestones; track m.id) {
                <div class="row-item">
                  <div>
                    <strong>{{ m.title }}</strong>
                    <div class="muted tabular">Due {{ m.dueDate }}</div>
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;">
                    <pp-badge [tone]="m.status === 'COMPLETED' ? 'success' : 'neutral'">{{
                      m.status
                    }}</pp-badge>
                    @if (hasPerm('milestone:manage') && m.status !== 'COMPLETED') {
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        (click)="completeMilestone(m.id)"
                      >
                        Complete
                      </button>
                    }
                  </div>
                </div>
              } @empty {
                <p class="muted">No milestones yet.</p>
              }
              @if (hasPerm('milestone:manage')) {
                <form [formGroup]="milestoneForm" (ngSubmit)="addMilestone()" class="inline-form">
                  <input
                    class="input"
                    formControlName="title"
                    placeholder="New milestone..."
                    style="flex:2;"
                  />
                  <input type="date" class="input" formControlName="dueDate" style="flex:1;" />
                  <button type="submit" class="btn btn-primary btn-sm">Add</button>
                </form>
              }
            </div>
          </div>

          <div class="card">
            <h2 class="card-title" style="margin-bottom:10px;">Recent Activity</h2>
            @for (a of activity(); track a.id) {
              <div class="row-item">
                <span
                  ><span class="mono">{{ a.action }}</span> ·
                  {{ a.actor?.fullName || 'System' }}</span
                >
                <span class="muted tabular">{{ a.createdAt | date: 'short' }}</span>
              </div>
            } @empty {
              <p class="muted">No activity yet.</p>
            }
          </div>
        }

        @case ('board') {
          @if (hasPerm('task:create')) {
            <form [formGroup]="taskForm" (ngSubmit)="createTask()" class="card quick-task-bar">
              <input
                class="input"
                formControlName="title"
                placeholder="Add a new task title..."
                style="flex:2;"
              />
              <select class="select" formControlName="priority" style="width:120px;">
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <select class="select" formControlName="status" style="width:140px;">
                @for (col of kanbanColumns; track col) {
                  <option [value]="col">{{ col.replace('_', ' ') }}</option>
                }
              </select>
              <input type="date" class="input" formControlName="dueDate" style="width:150px;" />
              <button type="submit" class="btn btn-primary">Add Task</button>
            </form>
          }

          <div class="kanban">
            @for (col of kanbanColumns; track col) {
              <div class="kanban-col">
                <div class="col-head">
                  <span>{{ col.replace('_', ' ') }}</span>
                  <span class="count tabular">{{ tasksByStatus(col).length }}</span>
                </div>
                @for (t of tasksByStatus(col); track t.id) {
                  <button type="button" class="task-card" (click)="openTask(t.id)">
                    <div class="tc-top">
                      <span class="mono muted">{{ t.taskKey }}</span>
                      <pp-badge
                        [tone]="
                          t.priority === 'CRITICAL'
                            ? 'danger'
                            : t.priority === 'HIGH'
                              ? 'warning'
                              : 'neutral'
                        "
                        >{{ t.priority }}</pp-badge
                      >
                    </div>
                    <div class="tc-title">{{ t.title }}</div>
                    <div class="tc-foot muted tabular">
                      @if (t.storyPoints) {
                        <span>{{ t.storyPoints }}pt</span>
                      }
                      @if (t.dueDate) {
                        <span>{{ t.dueDate }}</span>
                      }
                      <span>{{ t.commentCount }}💬</span>
                    </div>
                  </button>
                }
              </div>
            }
          </div>
        }

        @case ('agile') {
          <div class="grid-2" style="margin-bottom:16px;">
            <div class="card">
              <h2 class="card-title" style="margin-bottom:10px;">Epics & User Stories</h2>
              @for (ep of epics(); track ep.id) {
                <div class="row-item">
                  <div>
                    <strong>{{ ep.title }}</strong>
                    <div class="muted">
                      {{ ep.completedTaskCount }}/{{ ep.taskCount }} tasks ·
                      {{ ep.progressPercent }}%
                    </div>
                  </div>
                  <pp-badge tone="accent">{{ ep.status }}</pp-badge>
                </div>
              } @empty {
                <p class="muted">No epics yet.</p>
              }
              @if (hasPerm('epic:manage')) {
                <form [formGroup]="epicForm" (ngSubmit)="addEpic()" class="inline-form">
                  <input
                    class="input"
                    formControlName="title"
                    placeholder="New epic..."
                    style="flex:1;"
                  />
                  <button type="submit" class="btn btn-primary btn-sm">Add Epic</button>
                </form>
              }
            </div>

            <div class="card">
              <div class="card-header">
                <h2 class="card-title">Velocity Trend</h2>
                <pp-badge tone="success">Avg: {{ velocity()?.averageVelocity ?? 0 }} pts</pp-badge>
              </div>
              <div class="vel-bars">
                @for (vs of velocity()?.sprints ?? []; track vs.id) {
                  <div class="vel-item">
                    <div class="vel-bar-wrap">
                      <div
                        class="vel-bar"
                        [style.height.%]="
                          vs.committedPoints > 0 ? (vs.completedPoints / maxVel()) * 100 : 10
                        "
                      ></div>
                    </div>
                    <small class="muted">{{ vs.name.split('—')[0] }}</small>
                    <strong class="tabular" style="font-size:11px;"
                      >{{ vs.completedPoints }}/{{ vs.committedPoints }}</strong
                    >
                  </div>
                } @empty {
                  <p class="muted">Complete a sprint to measure velocity.</p>
                }
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Sprints</h2>
              @if (hasPerm('sprint:manage')) {
                <form
                  [formGroup]="sprintForm"
                  (ngSubmit)="addSprint()"
                  style="display:flex;gap:6px;"
                >
                  <input
                    class="input"
                    formControlName="name"
                    placeholder="Sprint name..."
                    style="width:180px;"
                  />
                  <input type="date" class="input" formControlName="endDate" style="width:140px;" />
                  <button type="submit" class="btn btn-primary btn-sm">Create Sprint</button>
                </form>
              }
            </div>
            @for (s of sprints(); track s.id) {
              <div class="sprint-box">
                <div
                  style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;"
                >
                  <div>
                    <strong>{{ s.name }}</strong> ·
                    <pp-badge
                      [tone]="
                        s.status === 'ACTIVE'
                          ? 'success'
                          : s.status === 'COMPLETED'
                            ? 'neutral'
                            : 'accent'
                      "
                      >{{ s.status }}</pp-badge
                    >
                    <div class="muted tabular">
                      {{ s.startDate || 'TBD' }} → {{ s.endDate || 'TBD' }} ·
                      {{ s.completedPoints }}/{{ s.committedPoints }} pts
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    @if (s.status === 'PLANNED' && hasPerm('sprint:start')) {
                      <button
                        type="button"
                        class="btn btn-primary btn-sm"
                        (click)="startSprint(s.id)"
                      >
                        Start Sprint
                      </button>
                    }
                    @if (s.status === 'ACTIVE' && hasPerm('sprint:complete')) {
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        (click)="completeSprint(s.id)"
                      >
                        Complete → Backlog
                      </button>
                    }
                  </div>
                </div>
                @if (s.retroWentWell || s.retroToImprove) {
                  <div class="retro-box">
                    <span><strong>Went well:</strong> {{ s.retroWentWell || '—' }}</span>
                    <span><strong>Improve:</strong> {{ s.retroToImprove || '—' }}</span>
                  </div>
                }
              </div>
            } @empty {
              <p class="muted">No sprints yet.</p>
            }
          </div>
        }

        @case ('timeline') {
          @if (timeline(); as tl) {
            @if (tl.conflicts.length > 0) {
              <div class="alert alert-warning">
                <strong>{{ tl.conflicts.length }} schedule conflict(s) detected:</strong>
                @for (c of tl.conflicts; track c.dependencyId) {
                  <div>
                    {{ c.blockerKey }} ends {{ c.blockerDueDate }}, before {{ c.blockedKey }} starts
                    ({{ c.blockedStartDate }}). Suggested start: {{ c.suggestedStartDate }}.
                  </div>
                }
              </div>
            }
            <div class="card">
              <h2 class="card-title" style="margin-bottom:12px;">Gantt Timeline & Milestones</h2>
              @for (t of tl.tasks; track t.id) {
                <div class="gantt-row">
                  <div class="gantt-label">
                    <span class="mono muted">{{ t.taskKey }}</span> {{ t.title }}
                  </div>
                  <div class="gantt-track">
                    <div
                      class="gantt-bar"
                      [style.left.%]="barLeft(t.startDate, t.dueDate, tl.tasks)"
                      [style.width.%]="barWidth(t.startDate, t.dueDate, tl.tasks)"
                    >
                      {{ t.dueDate || 'TBD' }}
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        }

        @case ('collab') {
          <div class="grid-2">
            <div class="card">
              <h2 class="card-title" style="margin-bottom:10px;">Discussions</h2>
              @if (hasPerm('discussion:manage')) {
                <form
                  [formGroup]="discForm"
                  (ngSubmit)="addDiscussion()"
                  style="margin-bottom:14px;"
                >
                  <div class="field">
                    <input class="input" formControlName="title" placeholder="Topic title..." />
                  </div>
                  <div class="field">
                    <textarea
                      class="textarea"
                      rows="2"
                      formControlName="bodyMd"
                      placeholder="Share context or ask a question..."
                    ></textarea>
                  </div>
                  <button type="submit" class="btn btn-primary btn-sm">Post Discussion</button>
                </form>
              }
              @for (d of discussions(); track d.id) {
                <div class="sprint-box">
                  <strong>{{ d.title }}</strong>
                  <p class="body-text">{{ d.bodyMd }}</p>
                  <small class="muted"
                    >{{ d.author?.fullName }} · {{ d.posts?.length ?? 0 }} replies</small
                  >
                </div>
              } @empty {
                <p class="muted">No discussions yet.</p>
              }
            </div>

            <div class="card">
              <h2 class="card-title" style="margin-bottom:10px;">Meeting Notes & Action Items</h2>
              @if (hasPerm('meeting_note:manage')) {
                <form [formGroup]="noteForm" (ngSubmit)="addNote()" style="margin-bottom:14px;">
                  <div class="grid-2">
                    <input class="input" formControlName="title" placeholder="Meeting title..." />
                    <input type="date" class="input" formControlName="meetingDate" />
                  </div>
                  <textarea
                    class="textarea"
                    rows="2"
                    formControlName="notesMd"
                    placeholder="Summary notes..."
                    style="margin-top:8px;"
                  ></textarea>
                  <button type="submit" class="btn btn-primary btn-sm" style="margin-top:8px;">
                    Save Note
                  </button>
                </form>
              }
              @for (n of meetingNotes(); track n.id) {
                <div class="sprint-box">
                  <strong>{{ n.title }}</strong>
                  <span class="muted tabular">({{ n.meetingDate | date: 'mediumDate' }})</span>
                  <p class="body-text">{{ n.notesMd }}</p>
                  @for (ai of n.actionItems; track ai.id) {
                    <div class="row-item">
                      <span>{{ ai.description }}</span>
                      @if (ai.promotedTask) {
                        <pp-badge tone="success">{{ ai.promotedTask.taskKey }}</pp-badge>
                      } @else if (hasPerm('task:create')) {
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          (click)="promoteItem(ai.id)"
                        >
                          Promote to Task
                        </button>
                      }
                    </div>
                  }
                </div>
              } @empty {
                <p class="muted">No meeting notes yet.</p>
              }
            </div>
          </div>
        }

        @case ('docs') {
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Project Documents & RAG Index</h2>
                <p class="card-subtitle">
                  Upload .md, .txt, .csv, or .json for immediate chunking and retrieval citations.
                </p>
              </div>
              @if (hasPerm('document:upload')) {
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  Upload Document
                  <input type="file" hidden (change)="uploadDoc($event)" />
                </label>
              }
            </div>
            @for (d of docs(); track d.id) {
              <div class="row-item">
                <div>
                  <strong>{{ d.title }}</strong>
                  <div class="muted">
                    {{ d.originalFilename }} · {{ d.chunkCount }} chunks ·
                    {{ d.embeddingModel || 'FTS-ready' }}
                  </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <pp-badge
                    [tone]="
                      d.status === 'INDEXED'
                        ? 'success'
                        : d.status === 'FAILED'
                          ? 'danger'
                          : 'warning'
                    "
                    >{{ d.status }}</pp-badge
                  >
                  @if (hasPerm('document:upload')) {
                    <button type="button" class="btn btn-secondary btn-sm" (click)="indexDoc(d.id)">
                      Index for RAG
                    </button>
                  }
                  @if (hasPerm('document:delete')) {
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      style="color:var(--status-danger);"
                      (click)="deleteDoc(d.id)"
                    >
                      Delete
                    </button>
                  }
                </div>
              </div>
            } @empty {
              <p class="muted">No project documents uploaded yet.</p>
            }
          </div>
        }

        @case ('budget') {
          @if (budget(); as b) {
            <div class="grid-4" style="margin-bottom:16px;">
              <div class="card stat">
                <span class="muted">Total Budget</span
                ><strong class="val tabular">{{ b.currency }} {{ b.totalBudget | number }}</strong>
              </div>
              <div class="card stat">
                <span class="muted">Estimated Cost</span
                ><strong class="val tabular"
                  >{{ b.currency }} {{ b.totalEstimatedCost | number }}</strong
                >
              </div>
              <div class="card stat">
                <span class="muted">Actual Cost</span
                ><strong class="val tabular"
                  >{{ b.currency }} {{ b.totalActualCost | number }}</strong
                >
              </div>
              <div class="card stat">
                <span class="muted">Utilization</span
                ><strong class="val tabular">{{ b.utilizationPercent }}%</strong
                ><pp-badge
                  [tone]="
                    b.alertLevel === 'CRITICAL'
                      ? 'danger'
                      : b.alertLevel === 'WARNING'
                        ? 'warning'
                        : 'success'
                  "
                  >{{ b.alertLevel }}</pp-badge
                >
              </div>
            </div>
            <div class="card">
              <h2 class="card-title" style="margin-bottom:10px;">Line Items</h2>
              @for (li of b.lineItems; track li.id) {
                <div class="row-item">
                  <span
                    ><strong>{{ li.label }}</strong> ·
                    <small class="muted">{{ li.category }}</small></span
                  >
                  <span class="tabular"
                    >Est: {{ b.currency }} {{ li.estimatedAmount }} · Actual non-labor:
                    {{ b.currency }} {{ li.actualNonLaborAmount }}</span
                  >
                </div>
              } @empty {
                <p class="muted">No budget line items yet.</p>
              }
            </div>
          }
        }

        @case ('ai') {
          <div class="grid-2">
            <div class="card">
              <div class="card-header">
                <h2 class="card-title">Evidence-Grounded Risk Analysis</h2>
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  (click)="runRiskAnalysis()"
                  [disabled]="analyzingRisks()"
                >
                  {{ analyzingRisks() ? 'Analyzing...' : 'Analyze Live Risks' }}
                </button>
              </div>
              @if (aiError()) {
                <div class="alert alert-error">{{ aiError() }}</div>
              }
              @if (riskReport(); as rr) {
                <p class="body-text">{{ rr.summary }}</p>
                @for (risk of rr.risks; track risk.title) {
                  <div class="sprint-box">
                    <div style="display:flex;justify-content:space-between;">
                      <strong>{{ risk.title }}</strong><pp-badge tone="danger">{{
                        risk.severity
                      }}</pp-badge>
                    </div>
                    <p class="muted">
                      {{ risk.evidence }} (Refs: {{ risk.evidenceRefs.join(', ') }})
                    </p>
                    <small>{{ risk.recommendation }}</small>
                  </div>
                }
              } @else {
                <p class="muted">
                  Requires live GEMINI_API_KEY or OPENAI_API_KEY configured on backend.
                </p>
              }
            </div>

            <div class="card">
              <h2 class="card-title" style="margin-bottom:10px;">
                Generate Tasks from Requirements
              </h2>
              <form [formGroup]="genTaskForm" (ngSubmit)="runTaskGen()">
                <textarea
                  class="textarea"
                  rows="4"
                  formControlName="requirements"
                  placeholder="Describe requirements or user stories..."
                ></textarea>
                <button
                  type="submit"
                  class="btn btn-primary btn-sm"
                  style="margin-top:8px;"
                  [disabled]="generatingTasks()"
                >
                  {{ generatingTasks() ? 'Generating...' : 'Generate Structured Tasks' }}
                </button>
              </form>
              @for (gt of generatedTasks(); track gt.title) {
                <div class="sprint-box" style="margin-top:10px;">
                  <strong>{{ gt.title }}</strong>
                  <p class="muted">{{ gt.description }} · {{ gt.estimatedHours }}h</p>
                </div>
              }
            </div>
          </div>
        }

        @case ('members') {
          <div class="card">
            <h2 class="card-title" style="margin-bottom:12px;">
              Project Members ({{ p.members.length }})
            </h2>
            @for (m of p.members; track m.id) {
              <div class="row-item">
                <div>
                  <strong>{{ m.fullName }}</strong> <span class="muted">{{ m.email }}</span>
                </div>
                <pp-badge tone="accent">{{ m.role }}</pp-badge>
              </div>
            }
            @if (hasPerm('project:members:manage')) {
              <form [formGroup]="memberForm" (ngSubmit)="addProjectMember()" class="inline-form">
                <select class="select" formControlName="userId" style="flex:2;">
                  <option value="">Select org member...</option>
                  @for (om of orgMembers(); track om.userId) {
                    <option [value]="om.userId">{{ om.fullName }} ({{ om.email }})</option>
                  }
                </select>
                <select class="select" formControlName="role" style="flex:1;">
                  @for (r of roles; track r) {
                    <option [value]="r">{{ r }}</option>
                  }
                </select>
                <button type="submit" class="btn btn-primary btn-sm">Assign</button>
              </form>
            }
          </div>
        }
      }

      @if (activeTask(); as tk) {
        <div class="drawer-backdrop" (click)="activeTask.set(null)">
          <div class="drawer" (click)="$event.stopPropagation()">
            <div class="card-header">
              <div>
                <span class="mono key-chip">{{ tk.taskKey }}</span>
                <h2 class="card-title" style="margin-top:6px;">{{ tk.title }}</h2>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" (click)="activeTask.set(null)">
                Close
              </button>
            </div>
            <div class="grid-2" style="margin-bottom:12px;">
              <div class="field">
                <label>Status</label>
                <select
                  class="select"
                  [value]="tk.status"
                  (change)="updateActiveTask({ status: $any($event.target).value })"
                >
                  @for (s of kanbanColumns; track s) {
                    <option [value]="s">{{ s.replace('_', ' ') }}</option>
                  }
                </select>
              </div>
              <div class="field">
                <label>Priority</label>
                <select
                  class="select"
                  [value]="tk.priority"
                  (change)="updateActiveTask({ priority: $any($event.target).value })"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
            </div>
            <p class="body-text">{{ tk.description || 'No description.' }}</p>
            <div class="muted tabular" style="margin-bottom:14px;">
              Est: {{ tk.estimatedHours }}h · Logged: {{ tk.actualHours }}h · Due:
              {{ tk.dueDate || '—' }}
            </div>

            <div class="section">
              <strong style="font-size:12px;">Log Time Entry</strong>
              <form [formGroup]="timeForm" (ngSubmit)="logTime(tk.id)" class="inline-form">
                <input type="date" class="input" formControlName="workDate" />
                <input
                  type="number"
                  step="0.5"
                  class="input"
                  formControlName="hours"
                  placeholder="Hours"
                  style="width:90px;"
                />
                <button type="submit" class="btn btn-secondary btn-sm">Log</button>
              </form>
            </div>

            <div class="section">
              <strong style="font-size:12px;">Comments ({{ tk.comments.length }})</strong>
              @for (c of tk.comments; track c.id) {
                <div class="comment-item">
                  <strong>{{ c.author.fullName }}</strong>
                  <small class="muted">{{ c.createdAt | date: 'short' }}</small>
                  <div>{{ c.bodyMd }}</div>
                </div>
              }
              <form [formGroup]="commentForm" (ngSubmit)="addComment(tk.id)" class="inline-form">
                <input
                  class="input"
                  formControlName="bodyMd"
                  placeholder="Write a comment (supports @email)..."
                  style="flex:1;"
                />
                <button type="submit" class="btn btn-primary btn-sm">Post</button>
              </form>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 2px;
      border-bottom: 1px solid var(--border-subtle);
      margin-bottom: 18px;
      overflow-x: auto;
    }
    .tab {
      padding: 9px 13px;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }
    .tab.active {
      color: var(--accent-primary);
      border-bottom-color: var(--accent-primary);
    }
    .key-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 5px;
      background: var(--bg-elevated);
    }
    .stat {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .val {
      font-size: 24px;
      font-weight: 600;
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
    .body-text {
      font-size: 13px;
      color: var(--text-secondary);
      margin: 0 0 10px;
      white-space: pre-wrap;
    }
    .health-box {
      padding: 10px 12px;
      background: var(--bg-elevated);
      border-radius: var(--radius-sm);
      font-size: 13px;
    }
    .row-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 9px 10px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      margin-bottom: 8px;
      font-size: 13px;
    }
    .inline-form {
      display: flex;
      gap: 8px;
      margin-top: 10px;
      flex-wrap: wrap;
    }
    .quick-task-bar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      padding: 12px;
    }
    .kanban {
      display: grid;
      grid-template-columns: repeat(6, minmax(220px, 1fr));
      gap: 12px;
      overflow-x: auto;
      padding-bottom: 8px;
    }
    .kanban-col {
      background: var(--bg-sidebar);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 280px;
    }
    .col-head {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      padding: 0 2px 4px;
    }
    .count {
      background: var(--bg-elevated);
      padding: 0 6px;
      border-radius: 999px;
    }
    .task-card {
      width: 100%;
      text-align: left;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      padding: 10px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .task-card:hover {
      border-color: var(--accent-primary);
    }
    .tc-top,
    .tc-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      font-size: 11px;
    }
    .tc-title {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary);
    }
    .sprint-box {
      padding: 12px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      margin-bottom: 10px;
    }
    .retro-box {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px dashed var(--border-subtle);
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .vel-bars {
      display: flex;
      align-items: flex-end;
      gap: 14px;
      height: 150px;
      padding-top: 12px;
    }
    .vel-item {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      flex: 1;
    }
    .vel-bar-wrap {
      width: 100%;
      max-width: 48px;
      height: 100px;
      background: var(--bg-elevated);
      border-radius: 5px;
      display: flex;
      align-items: flex-end;
      overflow: hidden;
    }
    .vel-bar {
      width: 100%;
      background: var(--accent-primary);
      border-radius: 5px 5px 0 0;
    }
    .gantt-row {
      display: grid;
      grid-template-columns: 260px 1fr;
      gap: 12px;
      align-items: center;
      padding: 7px 0;
      border-bottom: 1px solid var(--border-subtle);
      font-size: 12px;
    }
    .gantt-track {
      position: relative;
      height: 22px;
      background: var(--bg-elevated);
      border-radius: 4px;
    }
    .gantt-bar {
      position: absolute;
      top: 2px;
      height: 18px;
      min-width: 68px;
      background: var(--accent-primary);
      color: #fff;
      font-size: 10px;
      padding: 0 6px;
      border-radius: 4px;
      display: flex;
      align-items: center;
    }
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.4);
      z-index: 200;
      display: flex;
      justify-content: flex-end;
    }
    .drawer {
      width: 100%;
      max-width: 480px;
      background: var(--bg-surface);
      height: 100%;
      padding: 24px;
      overflow-y: auto;
      border-left: 1px solid var(--border-subtle);
      box-shadow: var(--shadow-md);
    }
    .section {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid var(--border-subtle);
    }
    .comment-item {
      padding: 8px 10px;
      background: var(--bg-elevated);
      border-radius: var(--radius-sm);
      margin-top: 8px;
      font-size: 13px;
    }
  `,
})
export class ProjectWorkspaceComponent implements OnInit {
  readonly projectId = input.required<string>();
  private readonly ws = inject(WorkspaceService);
  private readonly orgs = inject(OrganizationService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  readonly tab = signal<WorkspaceTab>('overview');
  readonly project = signal<any | null>(null);
  readonly tasks = signal<any[]>([]);
  readonly epics = signal<any[]>([]);
  readonly sprints = signal<any[]>([]);
  readonly velocity = signal<any | null>(null);
  readonly timeline = signal<any | null>(null);
  readonly discussions = signal<any[]>([]);
  readonly meetingNotes = signal<any[]>([]);
  readonly docs = signal<any[]>([]);
  readonly budget = signal<any | null>(null);
  readonly activity = signal<any[]>([]);
  readonly orgMembers = signal<any[]>([]);
  readonly activeTask = signal<any | null>(null);
  readonly riskReport = signal<any | null>(null);
  readonly generatedTasks = signal<any[]>([]);
  readonly aiError = signal<string | null>(null);
  readonly analyzingRisks = signal(false);
  readonly generatingTasks = signal(false);

  readonly roles = ORG_ROLES;
  readonly projectStatuses: ProjectStatus[] = [
    'PLANNING',
    'ACTIVE',
    'ON_HOLD',
    'COMPLETED',
    'ARCHIVED',
  ];
  readonly kanbanColumns: TaskStatus[] = [
    'BACKLOG',
    'TODO',
    'IN_PROGRESS',
    'IN_REVIEW',
    'DONE',
    'BLOCKED',
  ];
  readonly tabs: Array<{ id: WorkspaceTab; label: string; perm?: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'board', label: 'Kanban Board' },
    { id: 'agile', label: 'Backlog & Sprints' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'collab', label: 'Discussions & Notes' },
    { id: 'docs', label: 'Documents & RAG' },
    { id: 'budget', label: 'Budget', perm: 'budget:read' },
    { id: 'ai', label: 'AI Insights', perm: 'ai:assistant:query' },
    { id: 'members', label: 'Members' },
  ];

  readonly milestoneForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    dueDate: ['', Validators.required],
  });
  readonly taskForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    priority: ['MEDIUM' as Priority],
    status: ['TODO' as TaskStatus],
    dueDate: [''],
  });
  readonly epicForm = this.fb.nonNullable.group({ title: ['', Validators.required] });
  readonly sprintForm = this.fb.nonNullable.group({
    name: ['', Validators.required],
    endDate: [''],
  });
  readonly discForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    bodyMd: ['', Validators.required],
  });
  readonly noteForm = this.fb.nonNullable.group({
    title: ['', Validators.required],
    meetingDate: [new Date().toISOString().slice(0, 10)],
    notesMd: ['', Validators.required],
  });
  readonly memberForm = this.fb.nonNullable.group({
    userId: ['', Validators.required],
    role: ['DEVELOPER' as OrgRole],
  });
  readonly commentForm = this.fb.nonNullable.group({ bodyMd: ['', Validators.required] });
  readonly timeForm = this.fb.nonNullable.group({
    workDate: [new Date().toISOString().slice(0, 10)],
    hours: [2],
  });
  readonly genTaskForm = this.fb.nonNullable.group({ requirements: ['', Validators.required] });

  ngOnInit(): void {
    this.loadProject();
    const qt = this.route.snapshot.queryParamMap.get('tab') as WorkspaceTab | null;
    if (qt) this.selectTab(qt);
  }

  hasPerm(code: string): boolean {
    return (this.project()?.permissions ?? []).includes(code);
  }

  loadProject(): void {
    this.ws.getProject(this.projectId()).subscribe((p) => {
      this.project.set(p);
      this.ws.getProjectActivity(this.projectId()).subscribe((a) => this.activity.set(a));
    });
  }

  selectTab(next: WorkspaceTab): void {
    this.tab.set(next);
    const pid = this.projectId();
    if (next === 'board') this.ws.listProjectTasks(pid).subscribe((r) => this.tasks.set(r.data));
    if (next === 'agile') {
      this.ws.listEpics(pid).subscribe((r) => this.epics.set(r));
      this.ws.listSprints(pid).subscribe((r) => this.sprints.set(r));
      this.ws.getVelocity(pid).subscribe((r) => this.velocity.set(r));
    }
    if (next === 'timeline') this.ws.getTimeline(pid).subscribe((r) => this.timeline.set(r));
    if (next === 'collab') {
      this.ws.listDiscussions(pid).subscribe((r) => this.discussions.set(r));
      if (this.project()?.effectiveRole !== 'VIEWER_CLIENT') {
        this.ws.listMeetingNotes(pid).subscribe((r) => this.meetingNotes.set(r));
      }
    }
    if (next === 'docs') this.ws.listDocuments(pid).subscribe((r) => this.docs.set(r));
    if (next === 'budget') this.ws.getBudget(pid).subscribe((r) => this.budget.set(r));
    if (next === 'members')
      this.orgs.listMembers({ limit: 100 }).subscribe((r) => this.orgMembers.set(r.data));
  }

  tasksByStatus(status: TaskStatus) {
    return this.tasks().filter((t) => t.status === status);
  }

  maxVel(): number {
    const arr = this.velocity()?.sprints ?? [];
    return Math.max(10, ...arr.map((s: any) => Math.max(s.committedPoints, s.completedPoints)));
  }

  barLeft(start: string | null, due: string | null, all: any[]): number {
    const ref = all
      .map((t) => t.startDate || t.dueDate)
      .filter(Boolean)
      .sort()[0];
    if (!ref || (!start && !due)) return 0;
    const base = new Date(ref).getTime();
    const s = new Date(start ?? due!).getTime();
    return Math.max(0, Math.min(82, ((s - base) / (60 * 86400000)) * 100));
  }

  barWidth(start: string | null, due: string | null, _all: any[]): number {
    if (!start || !due) return 14;
    const days = Math.max(2, (new Date(due).getTime() - new Date(start).getTime()) / 86400000);
    return Math.max(12, Math.min(60, (days / 60) * 100));
  }

  transition(e: Event): void {
    const status = (e.target as HTMLSelectElement).value as ProjectStatus;
    this.ws.transitionProject(this.projectId(), status).subscribe({
      next: () => {
        this.toast.success(`Project moved to ${status}.`);
        this.loadProject();
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  addMilestone(): void {
    if (this.milestoneForm.invalid) return;
    this.ws.createMilestone(this.projectId(), this.milestoneForm.getRawValue()).subscribe({
      next: () => {
        this.milestoneForm.reset();
        this.loadProject();
        this.toast.success('Milestone added.');
      },
    });
  }

  completeMilestone(id: string): void {
    this.ws.updateMilestone(id, { status: 'COMPLETED' }).subscribe(() => this.loadProject());
  }

  createTask(): void {
    if (this.taskForm.invalid) return;
    const raw = this.taskForm.getRawValue();
    this.ws
      .createTask(this.projectId(), {
        title: raw.title,
        priority: raw.priority,
        status: raw.status,
        dueDate: raw.dueDate || undefined,
      })
      .subscribe({
        next: () => {
          this.taskForm.reset({ title: '', priority: 'MEDIUM', status: 'TODO', dueDate: '' });
          this.selectTab('board');
          this.toast.success('Task created.');
        },
      });
  }

  openTask(taskId: string): void {
    this.ws.getTask(taskId).subscribe((tk) => this.activeTask.set(tk));
  }

  updateActiveTask(patch: any): void {
    const tk = this.activeTask();
    if (!tk) return;
    this.ws.updateTask(tk.id, { ...patch, version: tk.version }).subscribe({
      next: () => {
        this.openTask(tk.id);
        this.selectTab('board');
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  logTime(taskId: string): void {
    this.ws.logTime(taskId, this.timeForm.getRawValue()).subscribe({
      next: () => {
        this.toast.success('Time logged.');
        this.openTask(taskId);
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  addComment(taskId: string): void {
    if (this.commentForm.invalid) return;
    this.ws.addComment(taskId, this.commentForm.getRawValue().bodyMd).subscribe(() => {
      this.commentForm.reset();
      this.openTask(taskId);
    });
  }

  addEpic(): void {
    if (this.epicForm.invalid) return;
    this.ws.createEpic(this.projectId(), this.epicForm.getRawValue()).subscribe(() => {
      this.epicForm.reset();
      this.selectTab('agile');
    });
  }

  addSprint(): void {
    if (this.sprintForm.invalid) return;
    this.ws.createSprint(this.projectId(), this.sprintForm.getRawValue()).subscribe(() => {
      this.sprintForm.reset();
      this.selectTab('agile');
    });
  }

  startSprint(id: string): void {
    this.ws.startSprint(id).subscribe({
      next: () => {
        this.toast.success('Sprint started.');
        this.selectTab('agile');
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  completeSprint(id: string): void {
    this.ws.completeSprint(id, { unfinishedDisposition: 'BACKLOG' }).subscribe({
      next: () => {
        this.toast.success('Sprint completed.');
        this.selectTab('agile');
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  addDiscussion(): void {
    if (this.discForm.invalid) return;
    this.ws.createDiscussion(this.projectId(), this.discForm.getRawValue()).subscribe(() => {
      this.discForm.reset();
      this.selectTab('collab');
    });
  }

  addNote(): void {
    if (this.noteForm.invalid) return;
    this.ws.createMeetingNote(this.projectId(), this.noteForm.getRawValue()).subscribe(() => {
      this.noteForm.reset({
        title: '',
        meetingDate: new Date().toISOString().slice(0, 10),
        notesMd: '',
      });
      this.selectTab('collab');
    });
  }

  promoteItem(id: string): void {
    this.ws.promoteActionItem(id).subscribe(() => {
      this.toast.success('Promoted to task.');
      this.selectTab('collab');
    });
  }

  uploadDoc(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.ws.uploadDocument(this.projectId(), file, file.name).subscribe({
      next: () => {
        this.toast.success('Document uploaded.');
        this.selectTab('docs');
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  indexDoc(id: string): void {
    this.ws.indexDocument(id).subscribe({
      next: (r) => {
        this.toast.success(`Indexed ${r.chunkCount} chunks (${r.indexingMode}).`);
        this.selectTab('docs');
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  deleteDoc(id: string): void {
    this.ws.deleteDocument(id).subscribe(() => this.selectTab('docs'));
  }

  runRiskAnalysis(): void {
    this.analyzingRisks.set(true);
    this.aiError.set(null);
    this.ws.analyzeRisks(this.projectId()).subscribe({
      next: (res) => {
        this.riskReport.set(res);
        this.analyzingRisks.set(false);
      },
      error: (err) => {
        this.aiError.set(extractErrorMessage(err).message);
        this.analyzingRisks.set(false);
      },
    });
  }

  runTaskGen(): void {
    if (this.genTaskForm.invalid) return;
    this.generatingTasks.set(true);
    this.aiError.set(null);
    this.ws.generateTasks(this.projectId(), this.genTaskForm.getRawValue().requirements).subscribe({
      next: (res) => {
        this.generatedTasks.set(res.tasks);
        this.generatingTasks.set(false);
      },
      error: (err) => {
        this.aiError.set(extractErrorMessage(err).message);
        this.generatingTasks.set(false);
      },
    });
  }

  addProjectMember(): void {
    if (this.memberForm.invalid) return;
    const raw = this.memberForm.getRawValue();
    this.ws.addProjectMember(this.projectId(), raw.userId, raw.role).subscribe(() => {
      this.toast.success('Project member assigned.');
      this.loadProject();
    });
  }
}
