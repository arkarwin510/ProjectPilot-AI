# Contributing to ProjectPilot AI

Thank you for contributing to **ProjectPilot AI**.

## Development Workflow
1. Create a feature branch from `main` using `feat/`, `fix/`, `docs/`, `refactor/`, or `test/` prefixes.
2. Follow [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat(auth): add refresh token reuse detection`
   - `fix(rbac): prevent removing last organization admin`
   - `test(tenant): add cross-org isolation spec`
3. Keep all TypeScript code in **strict mode** — avoid unexplained `any`.
4. Never commit `.env` files, API keys, passwords, or real customer data.
5. Add or update unit/integration tests for every domain rule or endpoint change.
6. Update `PROJECT_STATUS.md`, `CHANGELOG.md`, and (for architectural shifts) `ARCHITECTURE_DECISIONS.md`.

## Quality Checks Before Opening a PR
```bash
npm run lint
npm run format:check
npm run build
npm test
```

## Security Disclosures
Do not open public issues for security vulnerabilities. Report them directly to the repository maintainer.
