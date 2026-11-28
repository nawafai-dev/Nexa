# Contributing to Nexa

Nexa is the product and brand. Contributions should preserve the product experience and keep infrastructure providers behind the appropriate adapters.

## Development

The development branch is `main`. Please make changes in small, focused pull requests and include tests for behavior changes.

### Setup

1. Clone your organization's Nexa repository.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env`.
4. Apply Prisma migrations with `npm run migrate:deploy`.
5. Run `npm run dev`.

## Code style

Follow the existing TypeScript, React, and project formatting rules.

## Product identity

Do not introduce third-party provider names, starter-kit branding, or vendor logos into user-facing Nexa screens, emails, metadata, or marketing copy unless the provider is itself the explicit subject of a technical integration screen.
