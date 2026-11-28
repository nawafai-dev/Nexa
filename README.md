# Nexa

Nexa is a SaaS platform for AI digital employees. Companies can create employees from ready-made templates or build custom employees for specific roles, give them company knowledge, tools, permissions, and memory, then run and supervise their work.

## Product identity

Nexa is the product and brand. Internal runtimes, identity providers, vector stores, and other infrastructure are implementation details behind adapters and must not be presented as the Nexa brand.

## Core product

- AI Employees: Sales, Support, Accounting, Marketing, Research, and General templates
- Custom Employees and Company Templates
- Tasks, executions, retries, approvals, and activity
- Company Knowledge and tenant-scoped retrieval
- Employee Memory
- CRM basics: Companies, Contacts, Leads, Deals
- Usage and estimated cost tracking
- In-app notifications
- Arabic and English with RTL/LTR support
- Multi-tenant authorization with PostgreSQL RLS

## Architecture

```text
Nexa UI / API
      ↓
Nexa Services & Authorization
      ↓
AI Employee Runtime
      ↓
AIProvider Adapter
      ↓
Provider / Agent Runtime
```

The same adapter pattern is used for vector storage and external tools so Nexa business logic is not tied to a single vendor or runtime.

## Local development

1. Install Node.js 22+ and PostgreSQL 16+.
2. Copy `.env.example` to `.env` and configure the required values.
3. Install dependencies with `npm ci`.
4. Generate Prisma client with `npx prisma generate`.
5. Apply migrations with `npm run migrate:deploy`.
6. Start the application with `npm run dev`.

### PostgreSQL setup

The root `docker-compose.yml` runs a PostgreSQL 16 container for local development. It binds **only to localhost** (`127.0.0.1`) so the port is never exposed to external network interfaces.

A `POSTGRES_PASSWORD` value is **required** — the compose file has no default. Set it before starting services:

```bash
# .env (or export in your shell)
POSTGRES_PASSWORD=your-secure-password-here
POSTGRES_USER=nexa        # optional, defaults to nexa
POSTGRES_DB=nexa          # optional, defaults to nexa
POSTGRES_PORT=5432        # optional, defaults to 5432
```

Then start the database:

```bash
docker compose up -d db
```

> **Never commit a `.env` file containing real credentials.** Use `.env.example` as a reference template.

See `PRODUCTION_READINESS.md` for the production verification gate and `NEXA_HARDENING_REPORT.md` for the security hardening work.

## Academic Documentation

System analysis, architecture diagrams, and reports are available under [`docs/academic/`](docs/academic/README.md):

- [Academic Report (Arabic PDF)](docs/academic/Documentation/Nexa%20Academic%20Report%20AR.pdf)
- [Project Report (Arabic Markdown)](docs/academic/Documentation/Nexa%20Project%20Report%20AR.md)
- [Database & ERD](docs/academic/Database/README_AR.md)
- [DFD Diagrams](docs/academic/DFD%20Diagrams/README_AR.md)
- [UML Diagrams](docs/academic/UML%20Diagrams/README_AR.md)
- [UI/UX Specification](docs/academic/UI_UX/UI%20UX%20Specification.md)
