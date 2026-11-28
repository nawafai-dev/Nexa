# Nexa Hardening Report

## Implemented

- Completed the missing Prisma `Automation` relation and added the Nexa domain models for templates, memory, approvals, usage, audit, notifications, automations, knowledge documents, and CRM.
- Added a dedicated migration `20260818000000_nexa_hardening`.
- Removed unresolved RLS placeholders and added tenant policies for Nexa data.
- Added `withTenant()` which sets `app.tenant_id` with `SET LOCAL` inside a PostgreSQL transaction.
- Added backend validation with Zod for employees, tasks, approvals, memory and CRM.
- Added SSRF protection for external knowledge URLs, including DNS resolution, private/reserved IP blocking, redirect re-validation, protocol checks, timeout and response-size limits.
- Added an atomic task claim and a partial unique index preventing concurrent active executions for the same task.
- Added retry metadata (`attemptCount`, `maxAttempts`, `nextRetryAt`) and exponential backoff scheduling state.
- Added a real approval path for sensitive CRM tools. Approval is not treated as success until the CRM operation executes.
- Added `AIProvider` and Hermes adapter boundaries.
- Added audit and usage persistence.
- Added employee templates and Save as Company Template.
- Added employee memory API.
- Added CRM CRUD APIs.
- Added approval, activity and usage APIs.
- Added Arabic/English locale configuration and RTL/LTR document direction handling.
- Replaced the main team navigation with Nexa navigation.
- Replaced the visible application title/brand configuration with Nexa.

## Verification performed

- Transpiled 53 changed TypeScript/TSX files with the installed TypeScript compiler; no transpilation diagnostics were reported.
- Scanned all Prisma migration SQL files for unresolved `{parent}`, `{table}`, `{tenant}` or `{column}` placeholders; none remain.
- The final migration contains RLS policies for all new tenant-scoped Nexa tables and child tables.
- The package build script no longer uses `prisma db push`; it uses `prisma migrate deploy`.
- SSRF and tool-gateway unit tests were added.

## Environment limitations

The execution environment does not provide `docker`, `psql`, `postgres`, `initdb`, or a complete npm dependency installation. An `npm ci` attempt was interrupted while downloading/installing dependencies, and the local npm cache is incomplete. Therefore these checks could not honestly be marked as passed here:

- `prisma validate`
- `prisma generate` against the final schema
- `prisma migrate deploy` against a live PostgreSQL server
- full TypeScript type-check
- ESLint
- Prettier
- Jest
- Next.js production build
- live RLS cross-tenant integration test
- live Hermes execution
- live Chroma integration

The repository contains the migration, test scaffolding, Docker PostgreSQL configuration, and environment guidance needed to run those checks in a normal development/CI environment.

## RLS production requirement

PostgreSQL RLS is enabled on Nexa tenant tables. In production the application connection should use a PostgreSQL role that does not own/bypass the protected tables. Nexa sets `app.tenant_id` with `SET LOCAL` inside a transaction before tenant-scoped queries.

## Run

1. Start PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Install dependencies with `npm ci`.
4. Run `npx prisma migrate deploy`.
5. Run `npx prisma generate`.
6. Run `npm run check-prisma`.
7. Run `npm run check-types`.
8. Run `npm run check-lint`.
9. Run `npm test`.
10. Run `npm run build`.

Nexa is **not declared production-ready** until the live PostgreSQL, migration, RLS, dependency, type, lint, test and build gates pass.
