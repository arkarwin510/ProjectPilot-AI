import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { extractErrorMessage } from '../../core/interceptors/error.interceptor';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { BadgeComponent } from '../../shared/components/badge.component';

type AiTab = 'assistant' | 'planner' | 'logs';

@Component({
  selector: 'pp-ai-assistant',
  standalone: true,
  imports: [ReactiveFormsModule, DatePipe, JsonPipe, RouterLink, BadgeComponent],
  template: `
    <div class="page-header">
      <div>
        <h1 class="page-title">AI Project Manager</h1>
        <p class="page-subtitle">
          Provider-agnostic Gemini / OpenAI assistant with authorized tools, human approval gates,
          and RAG citations.
        </p>
      </div>
      @if (status(); as st) {
        <div style="display:flex;gap:6px;align-items:center;">
          <pp-badge [tone]="st.providers.gemini.configured ? 'success' : 'warning'">
            Gemini: {{ st.providers.gemini.configured ? 'Live' : 'No API key' }}
          </pp-badge>
          <pp-badge [tone]="st.providers.openai.configured ? 'success' : 'warning'">
            OpenAI: {{ st.providers.openai.configured ? 'Live' : 'No API key' }}
          </pp-badge>
        </div>
      }
    </div>

    @if (
      status() && !status().providers.gemini.configured && !status().providers.openai.configured
    ) {
      <div class="alert alert-warning">
        <strong>Live AI provider credentials are not configured.</strong>
        No mock AI answers are returned. Add <code>GEMINI_API_KEY</code> or
        <code>OPENAI_API_KEY</code> in <code>.env</code> and restart the API to run live planning,
        risk analysis, and tool-calling conversations.
      </div>
    }

    <div class="tabs">
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'assistant'"
        (click)="selectTab('assistant')"
      >
        Assistant & Approvals
      </button>
      <button
        type="button"
        class="tab"
        [class.active]="tab() === 'planner'"
        (click)="selectTab('planner')"
      >
        AI Project Planner
      </button>
      @if (auth.hasPermission('ai:logs:read')) {
        <button
          type="button"
          class="tab"
          [class.active]="tab() === 'logs'"
          (click)="selectTab('logs')"
        >
          Tool & Usage Logs
        </button>
      }
    </div>

    @switch (tab()) {
      @case ('assistant') {
        <div class="chat-layout">
          <div class="card chat-sidebar">
            <div class="card-header">
              <strong style="font-size:13px;">Conversations</strong>
              <button type="button" class="btn btn-primary btn-sm" (click)="newConversation()">
                New
              </button>
            </div>
            <div class="field" style="margin-bottom:10px;">
              <label for="ai-proj">Project context</label>
              <select
                id="ai-proj"
                class="select"
                [value]="selectedProjectId()"
                (change)="selectedProjectId.set($any($event.target).value)"
              >
                <option value="">Organization-wide</option>
                @for (p of projects(); track p.id) {
                  <option [value]="p.id">{{ p.key }} — {{ p.name }}</option>
                }
              </select>
            </div>
            <div class="conv-list">
              @for (c of conversations(); track c.id) {
                <button
                  type="button"
                  class="conv-item"
                  [class.active]="activeConv()?.id === c.id"
                  (click)="openConversation(c.id)"
                >
                  <span>{{ c.title }}</span>
                  <small class="muted">{{ c.lastMessageAt | date: 'short' }}</small>
                </button>
              } @empty {
                <p class="muted" style="margin:0;">
                  Start a new conversation to query live project data.
                </p>
              }
            </div>
          </div>

          <div class="card chat-main">
            @if (!activeConv()) {
              <div class="empty-chat">
                <h3>Ask ProjectPilot AI</h3>
                <p class="muted">
                  Examples: "What is the current project status?", "Which tasks are overdue?",
                  "Generate a weekly report", "Create a task to add load tests."
                </p>
                <button type="button" class="btn btn-primary" (click)="newConversation()">
                  Start conversation
                </button>
              </div>
            } @else {
              <div class="msg-list">
                @for (m of activeConv().messages; track m.id) {
                  <div class="msg" [class.user]="m.role === 'USER'">
                    <div class="msg-role">
                      {{ m.role }}
                      @if (m.model) {
                        · {{ m.model }}
                      }
                    </div>
                    <div class="msg-body">{{ m.contentText }}</div>
                  </div>
                }
                @for (act of activeConv().toolExecutions; track act.id) {
                  @if (act.requiresApproval) {
                    <div class="approval-card">
                      <div
                        style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"
                      >
                        <strong class="mono">{{ act.toolName }}</strong>
                        <pp-badge
                          [tone]="
                            act.status === 'EXECUTED'
                              ? 'success'
                              : act.status === 'PENDING_APPROVAL'
                                ? 'warning'
                                : 'neutral'
                          "
                        >
                          {{ act.status }}
                        </pp-badge>
                      </div>
                      <pre class="json-pre">{{ act.validatedInputJson | json }}</pre>
                      @if (
                        act.status === 'PENDING_APPROVAL' && auth.hasPermission('ai:action:approve')
                      ) {
                        <div style="display:flex;gap:8px;margin-top:8px;">
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            (click)="approveAction(act.id)"
                          >
                            Approve & Execute
                          </button>
                          <button
                            type="button"
                            class="btn btn-secondary btn-sm"
                            (click)="rejectAction(act.id)"
                          >
                            Reject
                          </button>
                        </div>
                      }
                    </div>
                  }
                }
              </div>

              @if (chatError()) {
                <div class="alert alert-error">{{ chatError() }}</div>
              }
              <form [formGroup]="chatForm" (ngSubmit)="sendMessage()" class="chat-input-row">
                <input
                  class="input"
                  formControlName="content"
                  placeholder="Ask about overdue tasks, sprint blockers, or propose a task..."
                  style="flex:1;"
                />
                <button type="submit" class="btn btn-primary" [disabled]="sending()">
                  {{ sending() ? 'Thinking...' : 'Send' }}
                </button>
              </form>
            }
          </div>
        </div>
      }

      @case ('planner') {
        <div class="grid-2">
          <div class="card">
            <h2 class="card-title" style="margin-bottom:12px;">Generate Structured Project Plan</h2>
            @if (planError()) {
              <div class="alert alert-error">{{ planError() }}</div>
            }
            <form [formGroup]="planForm" (ngSubmit)="generatePlan()" novalidate>
              <div class="field">
                <label for="pln-name">Project name</label>
                <input
                  id="pln-name"
                  class="input"
                  formControlName="projectName"
                  placeholder="Customer Analytics Portal"
                />
              </div>
              <div class="field">
                <label for="pln-desc">Description</label>
                <textarea
                  id="pln-desc"
                  rows="3"
                  class="textarea"
                  formControlName="description"
                  placeholder="Describe core product features and users..."
                ></textarea>
              </div>
              <div class="field">
                <label for="pln-obj">Objectives</label>
                <textarea
                  id="pln-obj"
                  rows="2"
                  class="textarea"
                  formControlName="objectives"
                  placeholder="Target outcomes and KPIs..."
                ></textarea>
              </div>
              <div class="grid-3">
                <div class="field">
                  <label for="pln-stack">Tech stack</label>
                  <input
                    id="pln-stack"
                    class="input"
                    formControlName="techStack"
                    placeholder="Angular, NestJS, PG"
                  />
                </div>
                <div class="field">
                  <label for="pln-wks">Timeline (weeks)</label>
                  <input id="pln-wks" type="number" class="input" formControlName="timelineWeeks" />
                </div>
                <div class="field">
                  <label for="pln-team">Team size</label>
                  <input id="pln-team" type="number" class="input" formControlName="teamSize" />
                </div>
              </div>
              <button
                type="submit"
                class="btn btn-primary"
                [disabled]="generatingPlan() || !auth.hasPermission('ai:plan:generate')"
              >
                {{ generatingPlan() ? 'Generating draft...' : 'Generate Draft Plan' }}
              </button>
            </form>
          </div>

          <div class="card">
            <h2 class="card-title" style="margin-bottom:12px;">Generated Drafts</h2>
            @for (d of drafts(); track d.id) {
              <div class="draft-card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>{{ d.title }}</strong>
                  <pp-badge [tone]="d.status === 'APPROVED' ? 'success' : 'warning'">{{
                    d.status
                  }}</pp-badge>
                </div>
                <small class="muted"
                  >{{ d.provider }} / {{ d.model }} · {{ d.createdAt | date: 'short' }}</small
                >
                @if (d.createdProject) {
                  <div style="margin-top:8px;">
                    <a
                      [routerLink]="['/projects', d.createdProject.id]"
                      class="btn btn-secondary btn-sm"
                    >
                      Open {{ d.createdProject.key }} →
                    </a>
                  </div>
                } @else if (d.status === 'DRAFT' && auth.hasPermission('ai:plan:approve')) {
                  <div style="margin-top:8px;">
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      (click)="approvePlan(d.id)"
                    >
                      Approve & Create Project
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <p class="muted" style="margin:0;">
                No plan drafts yet. Generate a draft to review before saving.
              </p>
            }
          </div>
        </div>
      }

      @case ('logs') {
        <div class="card">
          <h2 class="card-title" style="margin-bottom:12px;">AI Tool Execution Audit Trail</h2>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Tool</th>
                  <th>Status</th>
                  <th>Requested By</th>
                  <th>Approved By</th>
                  <th>Idempotency Key</th>
                </tr>
              </thead>
              <tbody>
                @for (l of toolLogs(); track l.id) {
                  <tr>
                    <td class="muted tabular">{{ l.createdAt | date: 'short' }}</td>
                    <td>
                      <span class="mono">{{ l.toolName }}</span>
                    </td>
                    <td>
                      <pp-badge
                        [tone]="
                          l.status === 'EXECUTED'
                            ? 'success'
                            : l.status === 'PENDING_APPROVAL'
                              ? 'warning'
                              : 'danger'
                        "
                        >{{ l.status }}</pp-badge
                      >
                    </td>
                    <td class="muted">{{ l.requestedBy?.email || '—' }}</td>
                    <td class="muted">{{ l.approvedBy?.email || '—' }}</td>
                    <td class="mono muted" style="font-size:11px;">{{ l.idempotencyKey }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="muted" style="text-align:center;padding:20px;">
                      No AI tool executions logged yet.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 4px;
      border-bottom: 1px solid var(--border-subtle);
      margin-bottom: 18px;
    }
    .tab {
      padding: 9px 14px;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .tab.active {
      color: var(--accent-primary);
      border-bottom-color: var(--accent-primary);
    }
    .chat-layout {
      display: grid;
      grid-template-columns: 280px 1fr;
      gap: 16px;
      min-height: 460px;
    }
    @media (max-width: 860px) {
      .chat-layout {
        grid-template-columns: 1fr;
      }
    }
    .conv-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .conv-item {
      width: 100%;
      text-align: left;
      padding: 8px 10px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      background: var(--bg-surface);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 13px;
    }
    .conv-item.active {
      border-color: var(--accent-primary);
      background: var(--accent-soft);
    }
    .chat-main {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 12px;
    }
    .empty-chat {
      margin: auto;
      text-align: center;
      max-width: 420px;
      padding: 40px 12px;
    }
    .msg-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-height: 420px;
      overflow-y: auto;
    }
    .msg {
      padding: 10px 12px;
      border-radius: var(--radius-md);
      background: var(--bg-elevated);
      font-size: 13px;
    }
    .msg.user {
      background: var(--accent-soft);
      align-self: flex-end;
      max-width: 82%;
    }
    .msg-role {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 4px;
    }
    .msg-body {
      white-space: pre-wrap;
    }
    .approval-card {
      border: 1px solid var(--status-warning);
      background: var(--status-warning-bg);
      border-radius: var(--radius-md);
      padding: 12px;
    }
    .json-pre {
      margin: 0;
      font-family: var(--font-mono);
      font-size: 11px;
      white-space: pre-wrap;
      background: var(--bg-surface);
      padding: 8px;
      border-radius: var(--radius-sm);
    }
    .chat-input-row {
      display: flex;
      gap: 8px;
    }
    .draft-card {
      padding: 12px;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-sm);
      margin-bottom: 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .muted {
      font-size: 12px;
      color: var(--text-muted);
    }
  `,
})
export class AiAssistantComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly ws = inject(WorkspaceService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);

  readonly tab = signal<AiTab>('assistant');
  readonly status = signal<any | null>(null);
  readonly projects = signal<any[]>([]);
  readonly selectedProjectId = signal('');
  readonly conversations = signal<any[]>([]);
  readonly activeConv = signal<any | null>(null);
  readonly drafts = signal<any[]>([]);
  readonly toolLogs = signal<any[]>([]);

  readonly sending = signal(false);
  readonly generatingPlan = signal(false);
  readonly chatError = signal<string | null>(null);
  readonly planError = signal<string | null>(null);

  readonly chatForm = this.fb.nonNullable.group({
    content: ['', [Validators.required]],
  });

  readonly planForm = this.fb.nonNullable.group({
    projectName: ['', [Validators.required, Validators.minLength(2)]],
    description: ['', [Validators.required, Validators.minLength(10)]],
    objectives: ['', [Validators.required, Validators.minLength(5)]],
    techStack: ['Angular, NestJS, PostgreSQL'],
    timelineWeeks: [8],
    teamSize: [4],
  });

  ngOnInit(): void {
    this.ws.getAiStatus().subscribe((st) => this.status.set(st));
    this.ws.listProjects({ limit: 100 }).subscribe((res) => this.projects.set(res.data));
    this.loadConversations();
    if (this.auth.hasPermission('ai:plan:generate')) {
      this.ws.listPlans().subscribe((res) => this.drafts.set(res));
    }
  }

  selectTab(next: AiTab): void {
    this.tab.set(next);
    if (next === 'logs' && this.auth.hasPermission('ai:logs:read')) {
      this.ws.getAiLogs().subscribe((res) => this.toolLogs.set(res.toolExecutions));
    }
  }

  loadConversations(): void {
    this.ws.listConversations().subscribe((list) => this.conversations.set(list));
  }

  newConversation(): void {
    this.ws.createConversation(this.selectedProjectId() || undefined).subscribe((conv) => {
      this.loadConversations();
      this.openConversation(conv.id);
    });
  }

  openConversation(id: string): void {
    this.chatError.set(null);
    this.ws.getConversation(id).subscribe((conv) => this.activeConv.set(conv));
  }

  sendMessage(): void {
    const conv = this.activeConv();
    if (!conv || this.chatForm.invalid) return;
    this.sending.set(true);
    this.chatError.set(null);
    const content = this.chatForm.getRawValue().content;
    this.ws.sendAiMessage(conv.id, content).subscribe({
      next: () => {
        this.chatForm.reset();
        this.sending.set(false);
        this.openConversation(conv.id);
      },
      error: (err) => {
        this.chatError.set(extractErrorMessage(err).message);
        this.sending.set(false);
      },
    });
  }

  approveAction(executionId: string): void {
    this.ws.approveAiAction(executionId).subscribe({
      next: () => {
        this.toast.success('AI action approved and executed.');
        if (this.activeConv()) this.openConversation(this.activeConv().id);
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  rejectAction(executionId: string): void {
    this.ws.rejectAiAction(executionId).subscribe({
      next: () => {
        this.toast.info('AI action rejected.');
        if (this.activeConv()) this.openConversation(this.activeConv().id);
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }

  generatePlan(): void {
    if (this.planForm.invalid) {
      this.planForm.markAllAsTouched();
      return;
    }
    this.generatingPlan.set(true);
    this.planError.set(null);
    this.ws.generatePlan(this.planForm.getRawValue()).subscribe({
      next: () => {
        this.toast.success('AI project plan draft generated.');
        this.generatingPlan.set(false);
        this.ws.listPlans().subscribe((res) => this.drafts.set(res));
      },
      error: (err) => {
        this.planError.set(extractErrorMessage(err).message);
        this.generatingPlan.set(false);
      },
    });
  }

  approvePlan(draftId: string): void {
    this.ws.approvePlan(draftId).subscribe({
      next: (res) => {
        this.toast.success(`Project ${res.createdProject?.key ?? ''} created from approved plan.`);
        this.ws.listPlans().subscribe((list) => this.drafts.set(list));
      },
      error: (err) => this.toast.error(extractErrorMessage(err).message),
    });
  }
}
