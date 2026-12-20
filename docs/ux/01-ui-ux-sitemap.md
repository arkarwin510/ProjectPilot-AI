# UI/UX Sitemap & Design System Specification

> **Inspiration:** Linear (clarity & speed), Jira (Agile depth), Asana (timelines & milestones), Notion (clean documents & structured views)  
> **Anti-Goal:** Avoid cluttered gradients, generic "AI purple glow" cards, or decorative pages lacking real backend wiring.

---

## 1. Application Sitemap

```mermaid
flowchart TD
    Auth["Public Auth Routes"]
    Auth --> Login["/login"]
    Auth --> Register["/register"]
    Auth --> Forgot["/forgot-password & /reset-password"]
    Auth --> Invite["/invitations/accept?token=..."]
    Auth --> Onboard["/onboarding (Create First Organization)"]

    Shell["Authenticated App Shell (Org Switcher + Theme + Notifications + Command Palette)"]
    Shell --> Overview["/overview (Org Health Dashboard)"]
    Shell --> MyTasks["/my-tasks (Cross-Project Assigned Tasks)"]
    Shell --> Projects["/projects (Directory & Filters)"]
    Projects --> ProjectNew["/projects/new (Manual or AI Plan Draft Wizard)"]
    Projects --> ProjWS["/projects/:projectId"]
    ProjWS --> POver["Overview & Health"]
    ProjWS --> PBoard["Kanban Board & Task List"]
    ProjWS --> PBacklog["Backlog, Epics & Stories"]
    ProjWS --> PSprints["Project Sprints & Retro"]
    ProjWS --> PTimeline["Milestones & Gantt Timeline"]
    ProjWS --> PBudget["Budget & Time Entries (P5)"]
    ProjWS --> PCollab["Discussions & Meeting Notes (P5)"]
    ProjWS --> PDocs["Documents & RAG Status (P5)"]
    ProjWS --> PRisks["AI Risk Analysis"]
    ProjWS --> PSet["Project Settings & Members"]

    Shell --> Roadmap["/roadmap (Portfolio Roadmap)"]
    Shell --> Sprints["/sprints (Active Sprints Across Projects)"]
    Shell --> Teams["/teams (Teams & Member Workload)"]
    Shell --> Reports["/reports (Analytics & Exports)"]
    Shell --> AI["/ai-assistant (Chat, Plan Drafts, Pending Approvals, Logs)"]
    Shell --> Settings["/settings"]
    Settings --> SProf["Profile & Sessions"]
    Settings --> SOrg["Organization Settings & AI Defaults"]
    Settings --> SMem["Members & Invitations"]
    Settings --> SAudit["Audit Logs"]
```

### Primary Sidebar Navigation (Exact Match to Section 9)
1. **Overview** (`/overview`)
2. **My Tasks** (`/my-tasks`)
3. **Projects** (`/projects`)
4. **Roadmap** (`/roadmap`)
5. **Sprints** (`/sprints`)
6. **Teams** (`/teams`)
7. **Reports** (`/reports`)
8. **AI Assistant** (`/ai-assistant`)
9. **Settings** (`/settings`)

*Features belonging to later phases (e.g., RAG Documents, Budget Costing before Phase 5) appear cleanly labeled with a muted `Planned` badge or disabled state rather than fake/mock screens.*

---

## 2. Layout Shell & Responsive Breakpoints

- **Desktop (≥ 1280 px):** Collapsible left sidebar (`240 px` → `64 px` icon rail), slim top bar (`52 px`: breadcrumbs, quick search / `Ctrl+K` command trigger, active org switcher, notification bell with badge, theme toggle, user menu), fluid main canvas (`max-w` capped only on prose/forms).
- **Tablet (768–1279 px):** Collapsed icon rail + slide-over navigation drawer; task detail opens as right drawer instead of split pane.
- **Mobile Web (375–767 px):** Top app bar + slide-over drawer; Kanban board supports horizontal snap columns **plus** a segmented list toggle for effortless touch interaction.
- **Contextual AI Slide-Over Panel:** Accessible inside any project workspace so PMs can ask *"What is blocking Sprint 3?"* without losing board/timeline context.

---

## 3. Visual Design System Tokens

### Color Strategy (Neutral Slate Base + Crisp Cobalt Accent)

| Token | Light Theme | Dark Theme | Usage |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` | `#0B0F17` | App backdrop |
| `--bg-surface` | `#FFFFFF` | `#111827` | Cards, panels, tables, drawers |
| `--bg-elevated` | `#F1F5F9` | `#1A2234` | Hover rows, subtle header wells |
| `--border-subtle` | `#E2E8F0` | `#243044` | 1px hairlines (no heavy shadows) |
| `--text-primary` | `#0F172A` | `#F1F5F9` | Primary headings & copy |
| `--text-secondary` | `#475569` | `#94A3B8` | Metadata, labels (WCAG AA checked) |
| `--accent-primary` | `#2563EB` | `#3B82F6` | Primary CTAs, active nav indicator |
| `--status-success` | `#059669` | `#10B981` | On Track / Done / Approved |
| `--status-warning` | `#D97706` | `#F59E0B` | At Risk / Approaching Due / Pending Approval |
| `--status-danger` | `#DC2626` | `#EF4444` | Critical / Overdue / Blocked |
| `--status-neutral` | `#64748B` | `#94A3B8` | Backlog / Archived / Draft |

### Typography & Spacing
- **Font Family:** `Inter` (UI) + `JetBrains Mono` (task keys like `PPA-42`, IDs, token metrics, code).
- **Scale:** 12 px (dense badges/metadata), 13 px (table cells), 14 px (body/UI default), 16 px (section headers), 20–24 px (page titles). Tabular numerals (`font-variant-numeric: tabular-nums`) enabled on all KPIs, estimates, dates, and budgets.
- **Spacing Grid:** 4 px base unit (`4, 8, 12, 16, 24, 32`).
- **Radius:** Sharp-modern (`6 px` inputs/buttons, `8 px` cards, `10 px` modals/drawers).

---

## 4. Core Reusable UI Components & Patterns

| Component | Key UX Behavior |
|---|---|
| `TaskDetailDrawer` | Slide-over editor for title, status, priority, assignees, estimates, dates, dependencies, subtasks, labels, comments, attachments, time entries, activity history |
| `KanbanBoard` | CDK Drag-and-Drop with accessible keyboard move menu, WIP count, priority/blocked badges, inline quick-create, optimistic rollback on API error |
| `DataTable` | Sortable, filterable, paginated table with density toggle, empty state, skeleton loader |
| `ConfirmDialog` | Explicit confirmation for destructive actions (delete task/milestone, archive project, remove member, revoke all sessions) |
| `AIPlanDraftEditor` | Interactive tree/table view allowing PM to edit scope, epics, stories, tasks, hours, dependencies, and milestones before clicking **Approve & Create Project** |
| `AIActionApprovalCard` | Compact structured diff card displaying tool name, target entity, before → after fields, actor reason, expiry timestamp, **Approve** / **Reject** buttons, and execution result badge |
| `CitationChip` | Clickable inline reference (`[Architecture Spec.pdf, p. 4]`) opening excerpt preview drawer |
| `HealthBadge` | `On Track` / `At Risk` / `Critical` badge with tooltip explaining exact formula inputs |

---

## 5. Mandatory States on Every Screen
1. **Loading:** Structural skeleton placeholders matching real layout (no blank flashes or full-page spinners).
2. **Empty:** Actionable guidance (e.g., *"No sprints yet — create a sprint from your backlog"* with primary CTA).
3. **Error:** Inline alert with clear message, `Retry` button, and subtle `Correlation ID` copy action.
4. **Validation:** Inline per-field error messages synced with backend DTO rules; submit button prevents double-submission.
5. **Read-Only / Permission:** Viewer/Client and archived-project views cleanly disable mutating controls with informative tooltip (*"Read-only access"* / *"Project is archived"*).
