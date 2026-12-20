import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ROLE_LABELS } from '../core/models/contracts';
import { AuthService } from '../core/services/auth.service';
import { ThemeService } from '../core/services/theme.service';
import { WorkspaceService } from '../core/services/workspace.service';
import { BadgeComponent } from '../shared/components/badge.component';
import { IconComponent, IconName } from '../shared/components/icon.component';

interface NavItem {
  label: string;
  route: string;
  icon: IconName;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

@Component({
  selector: 'pp-app-shell',
  standalone: true,
  imports: [DatePipe, RouterOutlet, RouterLink, RouterLinkActive, IconComponent, BadgeComponent],
  template: `
    <div
      class="shell"
      [class.collapsed]="sidebarCollapsed()"
      [class.mobile-open]="mobileMenuOpen()"
    >
      <div class="mobile-overlay" (click)="mobileMenuOpen.set(false)" aria-hidden="true"></div>

      <aside class="sidebar" aria-label="Primary navigation">
        <div class="sidebar-top">
          <a routerLink="/overview" class="brand" (click)="mobileMenuOpen.set(false)">
            <span class="brand-mark">P</span>
            @if (!sidebarCollapsed()) {
              <span class="brand-text">ProjectPilot <span class="ai-tag">AI</span></span>
            }
          </a>
          <button
            type="button"
            class="icon-btn collapse-btn"
            [attr.aria-label]="sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
            (click)="sidebarCollapsed.set(!sidebarCollapsed())"
          >
            <pp-icon name="chevron-left" [size]="16" />
          </button>
        </div>

        @if (!sidebarCollapsed()) {
          <div class="org-switcher-wrap">
            <label for="org-select" class="sr-only">Active organization</label>
            <select
              id="org-select"
              class="org-select"
              [value]="auth.activeOrgId() ?? ''"
              (change)="switchOrg($event)"
            >
              @for (org of auth.organizations(); track org.organizationId) {
                <option [value]="org.organizationId">{{ org.name }}</option>
              }
            </select>
            <a routerLink="/onboarding" class="new-org-link" title="Create another organization">
              <pp-icon name="plus" [size]="14" />
            </a>
          </div>
        }

        <nav class="nav-list">
          @for (item of navItems; track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive="active"
              class="nav-item"
              [title]="sidebarCollapsed() ? item.label : ''"
              (click)="mobileMenuOpen.set(false)"
            >
              <pp-icon [name]="item.icon" [size]="17" />
              @if (!sidebarCollapsed()) {
                <span class="nav-label">{{ item.label }}</span>
              }
            </a>
          }
        </nav>

        <div class="sidebar-footer">
          @if (!sidebarCollapsed() && activeRoleLabel()) {
            <div class="role-card">
              <span class="role-label">Current Role</span>
              <pp-badge tone="accent">{{ activeRoleLabel() }}</pp-badge>
            </div>
          }
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button
              type="button"
              class="icon-btn mobile-menu-btn"
              aria-label="Open navigation menu"
              (click)="mobileMenuOpen.set(true)"
            >
              <pp-icon name="menu" [size]="18" />
            </button>
            <div class="breadcrumb">
              <span class="crumb-org">{{ auth.activeOrg()?.name ?? 'Workspace' }}</span>
              @if (auth.user()?.isSuperAdmin) {
                <pp-badge tone="warning">Super Admin</pp-badge>
              }
            </div>
          </div>

          <div class="topbar-right">
            <div class="user-menu-wrap">
              <button
                type="button"
                class="icon-btn notif-trigger"
                aria-label="Notifications"
                [attr.aria-expanded]="notifOpen()"
                (click)="toggleNotifications()"
              >
                <pp-icon name="bell" [size]="17" />
                @if (unreadCount() > 0) {
                  <span class="notif-badge">{{ unreadCount() > 9 ? '9+' : unreadCount() }}</span>
                }
              </button>

              @if (notifOpen()) {
                <div class="notif-dropdown" role="region" aria-label="Notifications">
                  <div class="notif-head">
                    <strong>Notifications</strong>
                    @if (unreadCount() > 0) {
                      <button type="button" class="link-btn" (click)="markAllRead()">
                        Mark all read
                      </button>
                    }
                  </div>
                  <div class="dropdown-sep"></div>
                  @for (n of notifications(); track n.id) {
                    <button
                      type="button"
                      class="notif-item"
                      [class.unread]="!n.readAt"
                      (click)="markRead(n)"
                    >
                      <strong>{{ n.title }}</strong>
                      <span>{{ n.body }}</span>
                      <small>{{ n.createdAt | date: 'short' }}</small>
                    </button>
                  } @empty {
                    <p class="notif-empty">You're all caught up.</p>
                  }
                </div>
              }
            </div>

            <button
              type="button"
              class="icon-btn"
              [attr.aria-label]="
                theme.resolved() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
              "
              (click)="theme.toggle()"
            >
              <pp-icon [name]="theme.resolved() === 'dark' ? 'sun' : 'moon'" [size]="17" />
            </button>

            <div class="user-menu-wrap">
              <button
                type="button"
                class="user-trigger"
                (click)="notifOpen.set(false); userMenuOpen.set(!userMenuOpen())"
                [attr.aria-expanded]="userMenuOpen()"
              >
                <span class="avatar">{{ userInitials() }}</span>
                <span class="user-name">{{ auth.user()?.fullName }}</span>
                <pp-icon name="chevron-down" [size]="14" />
              </button>

              @if (userMenuOpen()) {
                <div class="user-dropdown" role="menu">
                  <div class="dropdown-meta">
                    <strong>{{ auth.user()?.fullName }}</strong>
                    <span>{{ auth.user()?.email }}</span>
                  </div>
                  <div class="dropdown-sep"></div>
                  <a
                    routerLink="/settings"
                    class="dropdown-item"
                    role="menuitem"
                    (click)="userMenuOpen.set(false)"
                  >
                    <pp-icon name="settings" [size]="15" />
                    Settings & Sessions
                  </a>
                  <a
                    routerLink="/onboarding"
                    class="dropdown-item"
                    role="menuitem"
                    (click)="userMenuOpen.set(false)"
                  >
                    <pp-icon name="building" [size]="15" />
                    Create Organization
                  </a>
                  <div class="dropdown-sep"></div>
                  <button
                    type="button"
                    class="dropdown-item danger"
                    role="menuitem"
                    (click)="signOut()"
                  >
                    <pp-icon name="logout" [size]="15" />
                    Sign out
                  </button>
                </div>
              }
            </div>
          </div>
        </header>

        <main class="content" (click)="userMenuOpen.set(false); notifOpen.set(false)">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: `
    .shell {
      display: flex;
      min-height: 100vh;
      background: var(--bg-canvas);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
    .sidebar {
      width: var(--sidebar-width);
      flex-shrink: 0;
      background: var(--bg-sidebar);
      border-right: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      position: sticky;
      top: 0;
      height: 100vh;
      transition: width 160ms ease;
      z-index: 40;
    }
    .shell.collapsed .sidebar {
      width: var(--sidebar-collapsed);
    }
    .sidebar-top {
      height: var(--topbar-height);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 12px;
      border-bottom: 1px solid var(--border-subtle);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 9px;
      color: var(--text-primary);
      font-weight: 600;
      font-size: 14px;
      text-decoration: none;
    }
    .brand-mark {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      background: var(--accent-primary);
      color: #fff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 13px;
      flex-shrink: 0;
    }
    .ai-tag {
      color: var(--accent-primary);
      font-weight: 600;
    }
    .shell.collapsed .collapse-btn {
      transform: rotate(180deg);
    }
    .org-switcher-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 10px 12px 6px;
    }
    .org-select {
      flex: 1;
      min-width: 0;
      padding: 6px 8px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .new-org-link {
      width: 28px;
      height: 28px;
      border-radius: var(--radius-sm);
      border: 1px solid var(--border-subtle);
      background: var(--bg-surface);
      color: var(--text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .new-org-link:hover {
      background: var(--bg-hover);
      color: var(--text-primary);
      text-decoration: none;
    }
    .nav-list {
      flex: 1;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      overflow-y: auto;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: var(--radius-sm);
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
      transition:
        background 110ms ease,
        color 110ms ease;
    }
    .nav-item:hover {
      background: var(--bg-hover);
      color: var(--text-primary);
      text-decoration: none;
    }
    .nav-item.active {
      background: var(--accent-soft);
      color: var(--accent-soft-text);
    }
    .nav-label {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .planned-dot {
      font-size: 10px;
      color: var(--text-muted);
      background: var(--bg-elevated);
      border: 1px solid var(--border-subtle);
      border-radius: 4px;
      padding: 0 5px;
      line-height: 1.6;
    }
    .sidebar-footer {
      padding: 12px;
      border-top: 1px solid var(--border-subtle);
    }
    .role-card {
      display: flex;
      flex-direction: column;
      gap: 4px;
      align-items: flex-start;
    }
    .role-label {
      font-size: 11px;
      color: var(--text-muted);
    }
    .main-area {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      height: var(--topbar-height);
      background: var(--bg-surface);
      border-bottom: 1px solid var(--border-subtle);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      position: sticky;
      top: 0;
      z-index: 30;
    }
    .topbar-left,
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 500;
    }
    .crumb-org {
      color: var(--text-primary);
    }
    .icon-btn {
      width: 32px;
      height: 32px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .icon-btn:hover {
      background: var(--bg-elevated);
      color: var(--text-primary);
    }
    .mobile-menu-btn,
    .mobile-overlay {
      display: none;
    }
    .user-menu-wrap {
      position: relative;
    }
    .notif-trigger {
      position: relative;
    }
    .notif-badge {
      position: absolute;
      top: 2px;
      right: 2px;
      min-width: 15px;
      height: 15px;
      padding: 0 4px;
      border-radius: 999px;
      background: var(--status-danger);
      color: #fff;
      font-size: 10px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
    }
    .notif-dropdown {
      position: absolute;
      right: 0;
      top: calc(100% + 6px);
      width: 320px;
      max-height: 380px;
      overflow-y: auto;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-md);
      padding: 6px;
      z-index: 60;
    }
    .notif-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 8px;
      font-size: 13px;
    }
    .link-btn {
      background: none;
      border: none;
      color: var(--accent-primary);
      font-size: 12px;
      cursor: pointer;
      padding: 0;
    }
    .notif-item {
      width: 100%;
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 8px 10px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      cursor: pointer;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .notif-item.unread {
      background: var(--accent-soft);
      color: var(--text-primary);
    }
    .notif-item:hover {
      background: var(--bg-elevated);
    }
    .notif-item strong {
      font-size: 12px;
    }
    .notif-item small {
      font-size: 11px;
      color: var(--text-muted);
    }
    .notif-empty {
      margin: 0;
      padding: 18px 10px;
      text-align: center;
      font-size: 12px;
      color: var(--text-muted);
    }
    .user-trigger {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 8px 4px 4px;
      border: 1px solid var(--border-subtle);
      border-radius: 999px;
      background: var(--bg-surface);
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }
    .user-trigger:hover {
      background: var(--bg-elevated);
    }
    .avatar {
      width: 24px;
      height: 24px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent-soft-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 600;
    }
    .user-dropdown {
      position: absolute;
      right: 0;
      top: calc(100% + 6px);
      width: 230px;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-md);
      padding: 6px;
      z-index: 60;
    }
    .dropdown-meta {
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
    }
    .dropdown-meta strong {
      font-size: 13px;
    }
    .dropdown-meta span {
      font-size: 12px;
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .dropdown-sep {
      height: 1px;
      background: var(--border-subtle);
      margin: 4px 0;
    }
    .dropdown-item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border: none;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-primary);
      font-size: 13px;
      cursor: pointer;
      text-decoration: none;
      text-align: left;
    }
    .dropdown-item:hover {
      background: var(--bg-elevated);
      text-decoration: none;
    }
    .dropdown-item.danger {
      color: var(--status-danger);
    }
    .content {
      flex: 1;
      padding: 28px;
      max-width: 1280px;
      width: 100%;
      margin: 0 auto;
    }
    @media (max-width: 860px) {
      .sidebar {
        position: fixed;
        left: 0;
        transform: translateX(-100%);
        transition: transform 180ms ease;
      }
      .shell.mobile-open .sidebar {
        transform: translateX(0);
      }
      .shell.mobile-open .mobile-overlay {
        display: block;
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.4);
        z-index: 35;
      }
      .mobile-menu-btn {
        display: inline-flex;
      }
      .collapse-btn,
      .user-name {
        display: none;
      }
      .content {
        padding: 18px;
      }
    }
  `,
})
export class AppShellComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly ws = inject(WorkspaceService);
  private readonly router = inject(Router);

  readonly sidebarCollapsed = signal(false);
  readonly mobileMenuOpen = signal(false);
  readonly userMenuOpen = signal(false);
  readonly notifOpen = signal(false);
  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = signal(0);

  ngOnInit(): void {
    this.loadNotifications();
  }

  loadNotifications(): void {
    this.ws.getNotifications().subscribe({
      next: (res) => {
        this.notifications.set(res.data as NotificationItem[]);
        this.unreadCount.set(res.unreadCount);
      },
      error: () => undefined,
    });
  }

  toggleNotifications(): void {
    const next = !this.notifOpen();
    this.userMenuOpen.set(false);
    this.notifOpen.set(next);
    if (next) this.loadNotifications();
  }

  markRead(item: NotificationItem): void {
    if (item.readAt) return;
    this.ws.markNotificationRead(item.id).subscribe(() => this.loadNotifications());
  }

  markAllRead(): void {
    this.ws.markAllNotificationsRead().subscribe(() => this.loadNotifications());
  }

  readonly navItems: NavItem[] = [
    { label: 'Overview', route: '/overview', icon: 'overview' },
    { label: 'My Tasks', route: '/my-tasks', icon: 'tasks' },
    { label: 'Projects', route: '/projects', icon: 'projects' },
    { label: 'Roadmap', route: '/roadmap', icon: 'roadmap' },
    { label: 'Sprints', route: '/sprints', icon: 'sprints' },
    { label: 'Teams', route: '/teams', icon: 'teams' },
    { label: 'Reports', route: '/reports', icon: 'reports' },
    { label: 'AI Assistant', route: '/ai-assistant', icon: 'ai' },
    { label: 'Settings', route: '/settings', icon: 'settings' },
  ];

  readonly activeRoleLabel = computed(() => {
    const role = this.auth.activeOrg()?.role;
    return role ? ROLE_LABELS[role] : null;
  });

  readonly userInitials = computed(() => {
    const name = this.auth.user()?.fullName ?? '';
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
  });

  switchOrg(event: Event): void {
    const orgId = (event.target as HTMLSelectElement).value;
    if (!orgId) return;
    this.auth.setActiveOrg(orgId);
    this.loadNotifications();
    // Refresh active route cleanly so org-scoped views reload real data
    const current = this.router.url;
    void this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
      void this.router.navigateByUrl(current);
    });
  }

  signOut(): void {
    this.userMenuOpen.set(false);
    this.auth.logout().subscribe(() => {
      void this.router.navigate(['/login']);
    });
  }
}
