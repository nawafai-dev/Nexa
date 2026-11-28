CREATE TABLE "EmployeeTemplate" (
  "id" TEXT NOT NULL,
  "teamId" TEXT,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "goal" TEXT NOT NULL,
  "systemInstructions" TEXT,
  "model" TEXT,
  "tools" JSONB NOT NULL DEFAULT '[]',
  "permissions" JSONB NOT NULL DEFAULT '[]',
  "memoryConfig" JSONB NOT NULL DEFAULT '{}',
  "isOfficial" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmployeeTemplate_teamId_idx" ON "EmployeeTemplate"("teamId");
CREATE INDEX "EmployeeTemplate_isOfficial_idx" ON "EmployeeTemplate"("isOfficial");
ALTER TABLE "EmployeeTemplate" ADD CONSTRAINT "EmployeeTemplate_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DigitalEmployee" ADD COLUMN "templateId" TEXT;
CREATE INDEX "DigitalEmployee_templateId_idx" ON "DigitalEmployee"("templateId");
ALTER TABLE "DigitalEmployee" ADD CONSTRAINT "DigitalEmployee_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "EmployeeTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "EmployeeMemory" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "employeeId" TEXT NOT NULL, "key" TEXT NOT NULL,
  "value" TEXT NOT NULL, "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeMemory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeMemory_employeeId_key_key" ON "EmployeeMemory"("employeeId","key");
CREATE INDEX "EmployeeMemory_teamId_idx" ON "EmployeeMemory"("teamId");
CREATE INDEX "EmployeeMemory_employeeId_idx" ON "EmployeeMemory"("employeeId");
ALTER TABLE "EmployeeMemory" ADD CONSTRAINT "EmployeeMemory_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeMemory" ADD CONSTRAINT "EmployeeMemory_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Approval" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "taskId" TEXT NOT NULL, "employeeId" TEXT NOT NULL,
  "requestedBy" TEXT, "action" TEXT NOT NULL, "details" TEXT NOT NULL, "reason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING', "decidedBy" TEXT, "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Approval_teamId_status_idx" ON "Approval"("teamId","status");
CREATE INDEX "Approval_taskId_idx" ON "Approval"("taskId");
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Approval" ADD CONSTRAINT "Approval_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "UsageRecord" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "employeeId" TEXT, "taskId" TEXT, "model" TEXT,
  "inputTokens" INTEGER NOT NULL DEFAULT 0, "outputTokens" INTEGER NOT NULL DEFAULT 0,
  "estimatedCost" DECIMAL(18,8), "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UsageRecord_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "UsageRecord_teamId_createdAt_idx" ON "UsageRecord"("teamId","createdAt");
CREATE INDEX "UsageRecord_employeeId_idx" ON "UsageRecord"("employeeId");
CREATE INDEX "UsageRecord_taskId_idx" ON "UsageRecord"("taskId");
ALTER TABLE "UsageRecord" ADD CONSTRAINT "UsageRecord_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UsageRecord" ADD CONSTRAINT "UsageRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UsageRecord" ADD CONSTRAINT "UsageRecord_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AuditEvent" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "actorId" TEXT, "employeeId" TEXT, "taskId" TEXT,
  "tool" TEXT, "action" TEXT NOT NULL, "status" TEXT, "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditEvent_teamId_createdAt_idx" ON "AuditEvent"("teamId","createdAt");
CREATE INDEX "AuditEvent_employeeId_idx" ON "AuditEvent"("employeeId");
CREATE INDEX "AuditEvent_taskId_idx" ON "AuditEvent"("taskId");
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "userId" TEXT, "type" TEXT NOT NULL,
  "title" TEXT NOT NULL, "message" TEXT NOT NULL, "readAt" TIMESTAMP(3), "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Notification_teamId_createdAt_idx" ON "Notification"("teamId","createdAt");
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId","readAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Automation" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "employeeId" TEXT NOT NULL, "name" TEXT NOT NULL,
  "triggerType" TEXT NOT NULL, "schedule" TEXT, "webhookSecretHash" TEXT, "enabled" BOOLEAN NOT NULL DEFAULT true,
  "configuration" JSONB NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Automation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Automation_teamId_enabled_idx" ON "Automation"("teamId","enabled");
CREATE INDEX "Automation_employeeId_idx" ON "Automation"("employeeId");
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Automation" ADD CONSTRAINT "Automation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "KnowledgeDocument" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "knowledgeBaseId" TEXT NOT NULL, "name" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL, "sourceUrl" TEXT, "mimeType" TEXT, "sizeBytes" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'READY', "collectionDocumentId" TEXT, "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "KnowledgeDocument_teamId_idx" ON "KnowledgeDocument"("teamId");
CREATE INDEX "KnowledgeDocument_knowledgeBaseId_idx" ON "KnowledgeDocument"("knowledgeBaseId");
ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_knowledgeBaseId_fkey" FOREIGN KEY ("knowledgeBaseId") REFERENCES "KnowledgeBase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CrmCompany" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "name" TEXT NOT NULL, "website" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrmCompany_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrmCompany_teamId_idx" ON "CrmCompany"("teamId");
ALTER TABLE "CrmCompany" ADD CONSTRAINT "CrmCompany_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CrmContact" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "companyId" TEXT, "name" TEXT NOT NULL, "email" TEXT, "phone" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrmContact_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrmContact_teamId_idx" ON "CrmContact"("teamId");
CREATE INDEX "CrmContact_companyId_idx" ON "CrmContact"("companyId");
ALTER TABLE "CrmContact" ADD CONSTRAINT "CrmContact_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CrmContact" ADD CONSTRAINT "CrmContact_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "CrmCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CrmLead" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "companyId" TEXT, "name" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'NEW',
  "value" DECIMAL(18,2), "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrmLead_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrmLead_teamId_status_idx" ON "CrmLead"("teamId","status");
CREATE INDEX "CrmLead_companyId_idx" ON "CrmLead"("companyId");
ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "CrmCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CrmDeal" (
  "id" TEXT NOT NULL, "teamId" TEXT NOT NULL, "companyId" TEXT, "name" TEXT NOT NULL, "stage" TEXT NOT NULL DEFAULT 'OPEN',
  "value" DECIMAL(18,2), "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrmDeal_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrmDeal_teamId_stage_idx" ON "CrmDeal"("teamId","stage");
CREATE INDEX "CrmDeal_companyId_idx" ON "CrmDeal"("companyId");
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "CrmCompany"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DigitalEmployee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DigitalEmployee" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Task" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KnowledgeBase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnowledgeBase" FORCE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeTemplate" FORCE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeMemory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeMemory" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Approval" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Approval" FORCE ROW LEVEL SECURITY;
ALTER TABLE "UsageRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UsageRecord" FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Automation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Automation" FORCE ROW LEVEL SECURITY;
ALTER TABLE "KnowledgeDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnowledgeDocument" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CrmCompany" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CrmCompany" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CrmContact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CrmContact" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CrmLead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CrmLead" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CrmDeal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CrmDeal" FORCE ROW LEVEL SECURITY;
CREATE POLICY "nexa_employee_template_select" ON "EmployeeTemplate"
  FOR SELECT
  USING ("isOfficial" = true OR "teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_employee_template_insert" ON "EmployeeTemplate"
  FOR INSERT
  WITH CHECK ("isOfficial" = false AND "teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_employee_template_update" ON "EmployeeTemplate"
  FOR UPDATE
  USING ("isOfficial" = false AND "teamId" = current_setting('app.tenant_id', true))
  WITH CHECK ("isOfficial" = false AND "teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_employee_template_delete" ON "EmployeeTemplate"
  FOR DELETE
  USING ("isOfficial" = false AND "teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_digitalemployee_tenant" ON "DigitalEmployee" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_task_tenant" ON "Task" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_knowledgebase_tenant" ON "KnowledgeBase" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_employeememory_tenant" ON "EmployeeMemory" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_approval_tenant" ON "Approval" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_usagerecord_tenant" ON "UsageRecord" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_auditevent_tenant" ON "AuditEvent" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_notification_tenant" ON "Notification" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_automation_tenant" ON "Automation" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_knowledgedocument_tenant" ON "KnowledgeDocument" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_crmcompany_tenant" ON "CrmCompany" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_crmcontact_tenant" ON "CrmContact" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_crmlead_tenant" ON "CrmLead" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));
CREATE POLICY "nexa_crmdeal_tenant" ON "CrmDeal" FOR ALL USING ("teamId" = current_setting('app.tenant_id', true)) WITH CHECK ("teamId" = current_setting('app.tenant_id', true));

-- Defense-in-depth: tenant_id must match every tenant-owned parent relation.
CREATE OR REPLACE FUNCTION nexa_enforce_same_tenant() RETURNS trigger AS $$
DECLARE parent_team TEXT;
BEGIN
  IF TG_TABLE_NAME = 'Task' THEN
    SELECT "teamId" INTO parent_team FROM "DigitalEmployee" WHERE id = NEW."employeeId";
  ELSIF TG_TABLE_NAME = 'EmployeeMemory' THEN
    SELECT "teamId" INTO parent_team FROM "DigitalEmployee" WHERE id = NEW."employeeId";
  ELSIF TG_TABLE_NAME = 'Approval' THEN
    SELECT "teamId" INTO parent_team FROM "Task" WHERE id = NEW."taskId";
    IF parent_team IS NULL OR parent_team <> NEW."teamId" THEN RAISE EXCEPTION 'cross-tenant task reference'; END IF;
    SELECT "teamId" INTO parent_team FROM "DigitalEmployee" WHERE id = NEW."employeeId";
  ELSIF TG_TABLE_NAME = 'UsageRecord' THEN
    IF NEW."employeeId" IS NOT NULL THEN
      SELECT "teamId" INTO parent_team FROM "DigitalEmployee" WHERE id = NEW."employeeId";
      IF parent_team IS NULL OR parent_team <> NEW."teamId" THEN RAISE EXCEPTION 'cross-tenant employee reference'; END IF;
    END IF;
    IF NEW."taskId" IS NOT NULL THEN
      SELECT "teamId" INTO parent_team FROM "Task" WHERE id = NEW."taskId";
      IF parent_team IS NULL OR parent_team <> NEW."teamId" THEN RAISE EXCEPTION 'cross-tenant task reference'; END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_TABLE_NAME = 'Automation' THEN
    SELECT "teamId" INTO parent_team FROM "DigitalEmployee" WHERE id = NEW."employeeId";
  ELSIF TG_TABLE_NAME = 'KnowledgeDocument' THEN
    SELECT "teamId" INTO parent_team FROM "KnowledgeBase" WHERE id = NEW."knowledgeBaseId";
  ELSIF TG_TABLE_NAME IN ('CrmContact','CrmLead','CrmDeal') THEN
    IF NEW."companyId" IS NULL THEN RETURN NEW; END IF;
    SELECT "teamId" INTO parent_team FROM "CrmCompany" WHERE id = NEW."companyId";
  END IF;
  IF parent_team IS NULL OR parent_team <> NEW."teamId" THEN
    RAISE EXCEPTION 'cross-tenant reference rejected for %', TG_TABLE_NAME USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER nexa_task_same_tenant BEFORE INSERT OR UPDATE ON "Task" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_memory_same_tenant BEFORE INSERT OR UPDATE ON "EmployeeMemory" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_approval_same_tenant BEFORE INSERT OR UPDATE ON "Approval" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_usage_same_tenant BEFORE INSERT OR UPDATE ON "UsageRecord" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_automation_same_tenant BEFORE INSERT OR UPDATE ON "Automation" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_knowledge_document_same_tenant BEFORE INSERT OR UPDATE ON "KnowledgeDocument" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_crm_contact_same_tenant BEFORE INSERT OR UPDATE ON "CrmContact" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_crm_lead_same_tenant BEFORE INSERT OR UPDATE ON "CrmLead" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();
CREATE TRIGGER nexa_crm_deal_same_tenant BEFORE INSERT OR UPDATE ON "CrmDeal" FOR EACH ROW EXECUTE FUNCTION nexa_enforce_same_tenant();

ALTER TABLE "EmployeeTool" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeeTool" FORCE ROW LEVEL SECURITY;
CREATE POLICY "nexa_employee_tool_tenant" ON "EmployeeTool" FOR ALL
USING (EXISTS (SELECT 1 FROM "DigitalEmployee" e WHERE e."id" = "EmployeeTool"."employeeId" AND e."teamId" = current_setting('app.tenant_id', true)))
WITH CHECK (EXISTS (SELECT 1 FROM "DigitalEmployee" e WHERE e."id" = "EmployeeTool"."employeeId" AND e."teamId" = current_setting('app.tenant_id', true)));
ALTER TABLE "EmployeePermission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EmployeePermission" FORCE ROW LEVEL SECURITY;
CREATE POLICY "nexa_employee_permission_tenant" ON "EmployeePermission" FOR ALL
USING (EXISTS (SELECT 1 FROM "DigitalEmployee" e WHERE e."id" = "EmployeePermission"."employeeId" AND e."teamId" = current_setting('app.tenant_id', true)))
WITH CHECK (EXISTS (SELECT 1 FROM "DigitalEmployee" e WHERE e."id" = "EmployeePermission"."employeeId" AND e."teamId" = current_setting('app.tenant_id', true)));
ALTER TABLE "TaskExecution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TaskExecution" FORCE ROW LEVEL SECURITY;
CREATE POLICY "nexa_task_execution_tenant" ON "TaskExecution" FOR ALL
USING (EXISTS (SELECT 1 FROM "Task" t WHERE t."id" = "TaskExecution"."taskId" AND t."teamId" = current_setting('app.tenant_id', true)))
WITH CHECK (EXISTS (SELECT 1 FROM "Task" t WHERE t."id" = "TaskExecution"."taskId" AND t."teamId" = current_setting('app.tenant_id', true)));


CREATE UNIQUE INDEX "TaskExecution_one_active_idx" ON "TaskExecution"("taskId") WHERE "status" IN ('STARTING','RUNNING','WAITING_APPROVAL');

ALTER TABLE "Task" ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "Task" ADD COLUMN "nextRetryAt" TIMESTAMP(3);
CREATE INDEX "Task_retry_idx" ON "Task"("status","nextRetryAt");
