# ProjectPilot AI

**ProjectPilot AI** is an AI-powered, multi-tenant project management and team collaboration SaaS platform built with **Angular**, **NestJS**, **TypeScript**, **PostgreSQL** (`pgvector` + Row-Level Security), **Prisma ORM**, and **Docker**.

> **Current Stage:** Phase 1 — Foundation *(Active Development / Verification)*  
> See [PROJECT_STATUS.md](./PROJECT_STATUS.md) for the exact status of every module and test gate.

---

## 1. Product Overview & Business Problems Solved

Modern delivery teams juggle disconnected tools for planning, Agile execution, scheduling, budgets, and risk tracking. ProjectPilot AI unifies these workflows with a permission-aware, grounded AI project manager:

- Strict multi-tenant organization isolation (application guards + PostgreSQL `FORCE ROW LEVEL SECURITY`).
- Six-role RBAC (`Super Admin`, `Organization Admin`, `Project Manager`, `Team Lead`, `Developer`, `Viewer / Client`) enforced on the backend.
- Roadmap across Phases 1–6: Projects, Kanban Tasks, Dependencies, Agile Sprints, Timelines, Reports, AI Plan Generation, Evidence-Grounded Risk Analysis, Controlled Human-Approved Tool Calling, RAG Documents (`pgvector`), Budgets, and Flutter mobile.

---

## 2. Architecture & Technology Stack

- **Monorepo:** `npm` workspaces (`packages/shared-types`, `apps/api`, `apps/web`)
- **Frontend (`apps/web`):** Angular 20 (standalone components, Signals + RxJS, lazy routes, semantic CSS design tokens with light/dark theme parity)
- **Backend (`apps/api`):** NestJS 11 modular monolith, REST `/api/v1`, OpenAPI/Swagger (`/api/docs`), Pino structured logging, Helmet, rate limiting, `bcryptjs` password hashing, JWT access + rotating `HttpOnly` refresh sessions
- **Database:** PostgreSQL 16+ (`pgvector` ready), Prisma ORM 6, SQL RLS migrations
- **Email (Dev):** Mailpit SMTP catcher (`:1025` SMTP / `:8025` Web UI)
- **AI (Phase 4–5):** Provider-agnostic adapter supporting Google Gemini and OpenAI
- **Mobile (Phase 6):** Flutter & Dart consuming the same `/api/v1` endpoints

---

## 3. Phase 1 Implemented Features

- **Authentication & Sessions:** Register, login, logout, logout-all, active session listing & revocation, rotating refresh cookies with token-family reuse detection, password reset flow, password change.
- **Multi-Tenant Organizations:** Create organization, org profile & settings (currency, timezone, weekly hours, default AI provider & monthly token cap), workspace switcher, cross-tenant `404` isolation, PostgreSQL RLS enforcement.
- **Memberships & Invitations:** Invite member by email with single-use hashed token, resend/revoke invitations, accept invitation (verifies invited email match), role updates, member removal, last-`ORG_ADMIN` protection.
- **RBAC & Audit Logs:** Shared permission matrix (`packages/shared-types`), NestJS guards (`JwtAuthGuard`, `TenantContextGuard`, `PermissionsGuard`), append-only tenant audit logs, audited Super Admin platform endpoints.
- **Angular Foundation:** Linear-inspired responsive shell, light/dark/system theme, org switcher, auth pages, onboarding wizard, live-data Overview, full tabbed Settings (Profile, Security & Sessions, Organization, Members & Invites, Audit Logs), and honest `Planned` pages for upcoming modules.

---

## 4. Local Development Setup

### Prerequisites
- Node.js `>= 22 LTS` & npm `>= 10`
- Docker Desktop (for `pgvector/pgvector:pg16` + Mailpit)

### Quick Start
```bash
# 1. Install workspace dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Edit .env with strong random JWT_ACCESS_SECRET and local DB passwords

# 3. Start PostgreSQL (pgvector) and Mailpit
npm run docker:up

# 4. Generate Prisma client, apply migrations, and seed demo data
npm run db:generate
npm run db:migrate:deploy
npm run db:seed

# 5. Build shared types (once, or after changes)
npm run build:shared

# 6. Start backend API (http://localhost:3000/api/v1 · Swagger: http://localhost:3000/api/docs)
npm run dev:api

# 7. In a second terminal, start Angular web app (http://localhost:4200)
npm run dev:web
```

Mailpit inbox for password reset and invitation emails: `http://localhost:8025`

### Local Development Demo Accounts (Seeded by `npm run db:seed`)
- Password (local seed only): `PilotDemo!2026` (override with `SEED_DEMO_PASSWORD`)
- **Super Admin:** `superadmin@projectpilot.local`
- **Acme Studio (`ORG_ADMIN`):** `maya@acme.local`
- **Acme Studio (`PROJECT_MANAGER`):** `priya@acme.local`
- **Acme Studio (`TEAM_LEAD`):** `devon@acme.local`
- **Acme Studio (`DEVELOPER`):** `sam@acme.local`
- **Acme Studio (`VIEWER_CLIENT`):** `elena@client.local`
- **Beta Labs (`ORG_ADMIN` — isolated second tenant):** `jordan@betalabs.local`

---

## 5. Verification Commands

```bash
npm run lint
npm run format:check
npm run build
npm run test:api       # Backend unit tests
npm run test:api:int   # Backend integration & multi-tenant RLS tests (requires live DB)
npm run test:web       # Angular unit tests (ChromeHeadless)
```

---

## 6. Documentation

- [Docs Index](./docs/README.md)
- [Project Status](./PROJECT_STATUS.md)
- [Changelog](./CHANGELOG.md)
- [Architecture Decision Records](./ARCHITECTURE_DECISIONS.md)
- [API Module Design](./docs/api/01-api-module-design.md)
- [Database ERD & Schema Design](./docs/database/01-erd-and-schema-design.md)
- [AI Architecture](./docs/ai/01-ai-architecture.md)
- [Development Roadmap](./docs/planning/01-development-roadmap.md)

---

## 7. Roadmap

- **Phase 0:** Discovery & Planning Documentation *(Done)*
- **Phase 1:** Foundation (Auth, Orgs, RBAC, Angular Shell, Docker, CI) *(Current)*
- **Phase 2:** Core Project Management (Projects, Teams, Milestones, Tasks, Kanban)
- **Phase 3:** Agile, Timeline & Reporting (Epics, Stories, Sprints, Gantt, Workload, Analytics)
- **Phase 4:** AI Project Manager (Plan Gen, Task Gen, Risk Analysis, Assistant, Approvals)
- **Phase 5:** Advanced SaaS (RAG `pgvector`, Budgets, Time Entries, Discussions, PDF Exports)
- **Phase 6:** Flutter Mobile App & GCP Cloud Deployment

## 8. License

[MIT License](./LICENSE)
