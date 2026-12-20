# Existing Codebase Assessment

> **Assessment Date:** 2026-12-20  
> **Repository:** `https://github.com/arkarwin510/ProjectPilot-AI.git`  
> **Local Workspace:** `d:\Personal\ProjectPilot-AI`  
> **Status:** Greenfield (empty repository — no source code or commits found)

---

## 1. Summary of Inspection Findings

In accordance with Section 3 of the master instructions, the local workspace, Git metadata, and configured remote repository were inspected prior to planning or writing any application code.

| Inspection Target | Result | Evidence |
|---|---|---|
| Workspace root files | Empty (no source files, configs, manifests, or docs) | Only `.git/` exists in `d:\Personal\ProjectPilot-AI` |
| Local Git branch & history | `main` branch initialized, **0 commits** | `git status`: `No commits yet`; `git log`: failed (no commits) |
| Configured Git remote | `origin` → `https://github.com/arkarwin510/ProjectPilot-AI.git` | `git config --local --list` |
| Remote branches / refs | **Empty** (no heads/branches published on remote) | `git ls-remote --heads origin` returned exit code `0` with no output |
| Local refs / tags | Empty | `.git/refs/heads` and `.git/refs/tags` contain no entries |
| Existing AI Business Workflow Agent | **Not present in this repository** | No files or branches exist locally or on `origin` |

---

## 2. Architecture, Dependencies & Reusable Modules Review

Because the repository contains no source code yet:

- **Current Architecture:** None (greenfield starting point).
- **Existing Dependencies:** None (`package.json`, `pubspec.yaml`, `Dockerfile`, `docker-compose.yml`, and Prisma schemas do not exist).
- **Existing Database Design:** None.
- **Reusable Modules:** None available to preserve within this repository.
- **Existing AI Business Workflow Agent Implementation:** Cannot be reviewed because it is not present in `ProjectPilot-AI`.

### Handling a Potential External "AI Business Workflow Agent"

Section 3 references reviewing an existing *AI Business Workflow Agent* implementation. Two possibilities exist:

1. **It lives in a separate local directory or GitHub repository** that has not yet been imported or pushed into `ProjectPilot-AI`.
2. **It is a conceptual prior project / planned capability** to be redesigned directly inside ProjectPilot AI.

**Migration / Integration Readiness:**  
Rather than blocking Phase 0 planning, the proposed [AI Architecture](../ai/01-ai-architecture.md) defines a clean, decoupled `apps/api/src/ai/` module with explicit boundaries (`providers/`, `orchestrator/`, `tools/`, `schemas/`, `rag/`, `approvals/`, `evaluation/`). If an existing AI Business Workflow Agent repository is supplied before Phase 1 (or before Phase 4), its reusable prompt templates, tool handlers, and workflow state definitions can be audited and mapped directly into these sub-modules without redesigning the rest of the platform.

---

## 3. Local Development Environment Snapshot

A lightweight, read-only toolchain check was performed inside the workspace sandbox:

| Tool | Observed Status | Notes |
|---|---|---|
| Git | Available | Configured with `origin` tracking `main` |
| Docker | `Docker version 29.2.1, build a5c7197` | Ready for local PostgreSQL + `pgvector` container in Phase 1 |
| Node.js / npm / pnpm | `Access is denied` in current sandbox check | Verify exact Node LTS version (target: Node 22 LTS) and preferred package manager (`pnpm` vs `npm`) on host before Phase 1 scaffolding |
| Flutter / Dart | Not found on sandbox `PATH` | Only needed for Phase 6 mobile development; does not block Phases 1–5 |

> [!NOTE]
> No system settings or global tooling were altered during Phase 0. Environment verification for Node.js, package manager, and PostgreSQL client tools is tracked as a Phase 1 pre-flight task.

---

## 4. Technical Debt & Risk Baseline

Starting greenfield eliminates legacy code debt but introduces **architectural drift risk** if foundational guardrails are not established early. The Phase 0 plan prevents common SaaS/AI technical debt from day one:

| Potential Debt / Risk | Preventive Design Choice | Reference |
|---|---|---|
| Cross-tenant data leakage (IDOR) | Tenant-scoped `organizationId` keys, server-side guards, Prisma scoping helpers, and PostgreSQL RLS defense-in-depth | [ADR-004](../../ARCHITECTURE_DECISIONS.md#adr-004-dual-layer-multi-tenant-isolation), [RBAC Matrix](./05-roles-and-permissions-matrix.md) |
| Frontend-only authorization | Deny-by-default NestJS permission guards + project-level membership checks on every endpoint and AI tool | [RBAC Matrix](./05-roles-and-permissions-matrix.md) |
| Tight coupling to one LLM vendor | Provider-agnostic `LLMProvider` and `EmbeddingProvider` interfaces (Gemini + OpenAI adapters) | [AI Architecture](../ai/01-ai-architecture.md) |
| Unverified AI writes / duplicate mutations | Schema validation, human-in-the-loop approval state, and idempotency keys on mutating tools | [ADR-008](../../ARCHITECTURE_DECISIONS.md#adr-008-human-in-the-loop-confirmation-and-idempotency-for-ai-write-actions) |
| Hardcoded demo metrics in UI | Strict rule: all KPIs/charts aggregate real PostgreSQL queries; realistic demo state comes exclusively from an idempotent seed script | [PRD](./02-prd.md), [API Design](../api/01-api-module-design.md) |
| Over-engineered microservices | Modular monolith in NestJS with explicit module boundaries and zero premature distributed complexity | [ADR-001](../../ARCHITECTURE_DECISIONS.md#adr-001-modular-monolith-in-nestjs) |

---

## 5. Discovery Questions Requiring User Confirmation

Before transitioning from Phase 0 to Phase 1 coding, please confirm:

1. **Existing AI Business Workflow Agent:** Does an existing codebase reside in another repo/folder that should be imported and audited first, or should `apps/api/src/ai/` be built fresh?
2. **Package Manager & Monorepo Tooling:** Do you prefer `pnpm` workspaces (fast, strict dependency isolation) or `npm` workspaces, and plain workspace scripts vs Turborepo?
3. **Angular UI Component System:** Angular Material (M3 theme + CDK Drag-and-Drop) or Tailwind CSS + Angular CDK primitives (Linear-like minimal styling)? *(Proposed default: Angular Material M3 + CDK with restrained custom design tokens, see [ADR-009](../../ARCHITECTURE_DECISIONS.md#adr-009-angular-standalone-architecture-and-ui-component-system).)*
4. **Authentication Strategy:** Self-managed NestJS JWT + rotating HttpOnly refresh cookies (full SaaS portability, zero vendor lock-in), or Firebase Auth integration? *(Proposed default: self-managed JWT + DB-backed refresh sessions, see [ADR-005](../../ARCHITECTURE_DECISIONS.md#adr-005-self-managed-jwt-with-rotating-httponly-refresh-sessions).)*
5. **Email Delivery in Dev vs Prod:** Mailpit/SMTP container for local dev (password reset & org invites) and Resend/SendGrid/GCP-compatible SMTP adapter for prod?
6. **AI Model Defaults & Keys:** Which primary LLM provider should be default in local dev (`gemini` vs `openai`), and will API keys be supplied via `.env`? *(Both adapters will be built; runtime selection is config-driven.)*
7. **License Choice:** MIT License (common for open portfolio SaaS projects) or proprietary/all-rights-reserved?
8. **Git Commit / Branch Strategy:** Direct phased PRs to `main` using Conventional Commits (`feat:`, `docs:`, `fix:`, `test:`)?
