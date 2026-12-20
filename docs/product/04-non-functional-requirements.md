# Non-Functional Requirements (NFR)

> **Version:** 1.0 (Phase 0 Proposal)  
> **Last Updated:** 2026-12-20

---

## 1. Security & Data Isolation

| ID | Requirement | Target / Verification |
|---|---|---|
| NFR-SEC-01 | Password hashing | Argon2id (memory ≥ 64 MiB, iterations ≥ 3) or bcrypt cost ≥ 12; never plaintext or reversible encryption. |
| NFR-SEC-02 | Token & session hygiene | Access JWT ≤ 15 min TTL; refresh token opaque 256-bit random value stored SHA-256 hashed in DB with rotation + reuse detection (revoke token family on reuse). |
| NFR-SEC-03 | Tenant isolation | Dual-layer: NestJS Tenant/RBAC guards + Prisma scoped queries + PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`) on tenant-scoped tables. Tested by cross-tenant IDOR suite. |
| NFR-SEC-04 | Input & upload hardening | Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), parameterized Prisma queries only, MIME magic-byte check + size limit (max 25 MB/doc, 10 MB/task attachment), safe download headers (`Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`). |
| NFR-SEC-05 | HTTP security headers & rate limiting | Helmet headers, strict CORS allow-list, rate limits on auth (e.g., 10 req/min/IP), uploads, and AI endpoints (per-user & per-org quota). |
| NFR-SEC-06 | Secrets management | Zero secrets committed to Git; `.env.example` documents keys only; production reads from GCP Secret Manager. |
| NFR-SEC-07 | Auditability | Security & governance mutations (auth events, role changes, invites, archives, AI approvals) append immutable records to `AuditLog` with actor, org, IP/user-agent, and before/after summary (secrets redacted). |

---

## 2. Performance & Scalability

| ID | Requirement | Target |
|---|---|---|
| NFR-PERF-01 | Standard REST read API latency (P95) | < 300 ms at 100 concurrent virtual users on realistic seed volume (100 projects, 10,000 tasks). |
| NFR-PERF-02 | Write API latency (P95) | < 500 ms (excluding file extraction and LLM calls). |
| NFR-PERF-03 | Pagination everywhere | Every collection endpoint enforces bounded pagination (default `limit=25`, max `100`). |
| NFR-PERF-04 | Database index coverage | Composite indexes aligned to `(organization_id, project_id, ...)` filter/sort paths and `pgvector` HNSW index for cosine similarity search. |
| NFR-PERF-05 | Frontend load performance | Lazy-loaded Angular feature routes; initial JS bundle target < 500 KB gzipped; LCP < 2.5 s on broadband. |
| NFR-PERF-06 | AI latency & streaming | Tool/Q&A responses target < 10 s P95 (with optional SSE streaming in P4/P5); Plan Generation draft < 20 s P95; hard timeout 45 s with graceful fallback. |

---

## 3. Reliability & Availability

| ID | Requirement | Target |
|---|---|---|
| NFR-REL-01 | Transactional integrity | Multi-step operations (org creation, plan approval commit, sprint completion carryover, dependency cycles, refresh token rotation) execute in PostgreSQL transactions. |
| NFR-REL-02 | Idempotency | All mutating AI tool executions and plan approvals require an `Idempotency-Key` / DB unique constraint to guarantee at-most-once side effects on retries or double-clicks. |
| NFR-REL-03 | Graceful degradation | LLM outage disables AI features cleanly with clear status banner while 100% of core project management features remain operational. |
| NFR-REL-04 | Backup & recovery readiness | Cloud SQL automated daily backups + point-in-time recovery (PITR) documented in Phase 6 deployment guide (target RPO ≤ 24 h, RTO ≤ 2 h for initial SaaS tier). |

---

## 4. Observability & Operations

| ID | Requirement | Target |
|---|---|---|
| NFR-OBS-01 | Structured logging | JSON structured logs (e.g., Pino) carrying `timestamp`, `level`, `requestId`, `organizationId`, `userId`, `route`, `statusCode`, `latencyMs`; zero PII/password/token logging. |
| NFR-OBS-02 | AI telemetry | Every LLM request logs provider, model, prompt version, input/output tokens, estimated cost USD, latency, validation status, and error category. |
| NFR-OBS-03 | Health probes | `/api/v1/health/live` (process alive) and `/api/v1/health/ready` (DB ping) ready for Docker/Cloud Run health checks. |
| NFR-OBS-04 | Error traceability | Consistent error envelope containing a `correlationId` matching server logs so bugs can be traced cleanly without leaking stack traces in production. |

---

## 5. Maintainability & Engineering Quality

| ID | Requirement | Target |
|---|---|---|
| NFR-MAINT-01 | TypeScript strictness | `strict: true`, `noImplicitOverride`, `noUncheckedIndexedAccess` (or explicit justification), no unexplained `any`. |
| NFR-MAINT-02 | Linting & formatting | ESLint + Prettier enforced in CI; zero ignored warnings on new modules. |
| NFR-MAINT-03 | API contract documentation | Auto-generated OpenAPI 3.1 / Swagger UI kept in sync with NestJS DTOs & decorators. |
| NFR-MAINT-04 | Test coverage targets | ≥ 80% line coverage on critical backend domain services (auth, RBAC, projects, tasks, sprints, budgets, AI orchestration/tools); ≥ 70% overall backend; focused component/service/form tests on Angular. |
| NFR-MAINT-05 | Reproducible dev setup | `docker compose up` brings up PostgreSQL (`pgvector`) + dev mail catcher + optional full stack via a single documented command. |

---

## 6. UI/UX, Accessibility & Compatibility

| ID | Requirement | Target |
|---|---|---|
| NFR-UX-01 | Accessibility | WCAG 2.1 Level AA color contrast (≥ 4.5:1 normal text, ≥ 3:1 large text/UI controls), keyboard navigation for modals/menus/kanban alternatives, proper ARIA labels and focus traps. |
| NFR-UX-02 | Responsive design | Functional across Desktop (≥ 1280 px), Laptop (1024 px), Tablet (768 px), and Mobile Web (375 px) breakpoints. |
| NFR-UX-03 | Theme parity | Light and dark themes driven by semantic CSS variables with persisted user preference and `prefers-color-scheme` fallback. |
| NFR-UX-04 | Browser support | Latest 2 stable versions of Chrome, Edge, Firefox, and Safari. |

---

## 7. AI Safety, Grounding & Cost Controls

| ID | Requirement | Target |
|---|---|---|
| NFR-AI-01 | No arbitrary SQL or code execution | LLMs may only call strongly-typed, allow-listed backend tool functions validated with Zod/JSON Schema. |
| NFR-AI-02 | Prompt injection resilience | Untrusted document chunks and task descriptions are delimited as data blocks; system instructions never grant elevated privileges; tool RBAC is always re-checked server-side. |
| NFR-AI-03 | Grounded output & citations | Risk analysis and assistant answers reference real entity keys/IDs or document chunk citations; insufficient data produces an explicit "insufficient evidence" statement rather than hallucination. |
| NFR-AI-04 | Cost / quota guardrails | Per-org monthly token cap and per-user rolling rate limit (configurable via env/org settings) prevent runaway API spend. |
| NFR-AI-05 | Human-in-the-loop | Plan generation persists only as a draft until approved; mutating workflow actions (`create_task`, `assign_task`, `update_task_priority`, `create_milestone`, `generate_sprint_plan`) require explicit confirmation. |
