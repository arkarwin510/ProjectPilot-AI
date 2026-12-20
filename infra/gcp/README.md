# GCP Cloud Run Deployment Guide

## Recommended Production Topology
- **API:** Cloud Run (`projectpilot-api`, min instances 0–1, max 10)
- **Web SPA:** Cloud Run (`projectpilot-web`, Nginx static bundle) or Firebase Hosting
- **Database:** Cloud SQL for PostgreSQL 16 with `pgvector` extension, automated daily backups, and point-in-time recovery (PITR)
- **Object Storage:** Private Cloud Storage bucket (IAM-bound service account)
- **Secrets:** GCP Secret Manager (`DATABASE_URL`, `DIRECT_DATABASE_URL`, `JWT_ACCESS_SECRET`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, SMTP credentials)

## First-Time Setup Steps
1. Enable Cloud Run, Cloud Build, Artifact Registry, Cloud SQL Admin, and Secret Manager APIs.
2. Create an Artifact Registry Docker repository named `projectpilot`.
3. Provision Cloud SQL Postgres 16 instance, enable `pgcrypto` & `vector`, and create non-superuser role `projectpilot_app` (`NOSUPERUSER NOBYPASSRLS`) so Row-Level Security is enforced in production.
4. Store secrets in Secret Manager (never commit secrets to Git).
5. Run migrations via Cloud Run Job or CI step using `DIRECT_DATABASE_URL`: `npm run db:migrate:deploy`.
6. Deploy with: `gcloud builds submit --config=infra/gcp/cloudbuild.yaml`.
