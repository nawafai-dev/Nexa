# Nexa Production Readiness Gate

Nexa is considered Production Ready only when every executable gate below passes in a clean environment:

1. `npm ci`
2. `npm run check-prisma`
3. `npm run migrate:deploy` against a fresh PostgreSQL database
4. `npm run check-types`
5. `npm run check-lint`
6. `npm run check-format`
7. `npm test -- --runInBand`
8. `npm run build`
9. PostgreSQL RLS integration test using a non-superuser application role
10. Cross-tenant API authorization tests
11. Concurrent task execution/idempotency tests
12. SSRF tests including redirects and private/reserved destinations
13. Approval execution tests proving the external tool operation is actually executed after approval

`npm run build` deliberately does not run migrations. Deployments must run `npm run migrate:deploy` as a separate release step.

Do not mark the release Production Ready if any gate is skipped or only statically inspected.
