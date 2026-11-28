-- Nexa RLS verification.
-- Prerequisite: prisma migrate deploy on a fresh PostgreSQL database.
-- Execute as a non-superuser application role that is subject to FORCE ROW LEVEL SECURITY.
BEGIN;
SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000001', true);
INSERT INTO "Team" ("id","name","slug","createdAt","updatedAt")
VALUES ('00000000-0000-0000-0000-000000000001','Tenant One','tenant-one',now(),now())
ON CONFLICT ("id") DO NOTHING;
INSERT INTO "DigitalEmployee" ("id","teamId","name","role","goal","updatedAt")
VALUES ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','One','General','Test',now());

SELECT set_config('app.tenant_id', '00000000-0000-0000-0000-000000000002', true);
SELECT COUNT(*) AS cross_tenant_visible FROM "DigitalEmployee"
WHERE "id"='10000000-0000-0000-0000-000000000001';
-- Expected: 0

DO $$
BEGIN
  BEGIN
    INSERT INTO "DigitalEmployee" ("id","teamId","name","role","goal","updatedAt")
    VALUES ('20000000-0000-0000-0000-000000000001',
            '00000000-0000-0000-0000-000000000001','CrossTenant','General','Should fail',now());
    RAISE EXCEPTION 'RLS insert isolation failed';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END $$;
ROLLBACK;
