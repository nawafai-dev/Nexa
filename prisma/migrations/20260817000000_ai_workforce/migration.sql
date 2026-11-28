CREATE TABLE "DigitalEmployee" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "goal" TEXT NOT NULL,
  "systemInstructions" TEXT,
  "model" TEXT,
  "status" TEXT NOT NULL DEFAULT 'active',
  "configuration" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DigitalEmployee_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DigitalEmployee_teamId_idx" ON "DigitalEmployee"("teamId");
ALTER TABLE "DigitalEmployee" ADD CONSTRAINT "DigitalEmployee_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "EmployeeTool" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "toolName" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "configuration" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeTool_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeTool_employeeId_toolName_key" ON "EmployeeTool"("employeeId", "toolName");
CREATE INDEX "EmployeeTool_employeeId_idx" ON "EmployeeTool"("employeeId");
ALTER TABLE "EmployeeTool" ADD CONSTRAINT "EmployeeTool_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "EmployeePermission" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "permission" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeePermission_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeePermission_employeeId_permission_key" ON "EmployeePermission"("employeeId", "permission");
CREATE INDEX "EmployeePermission_employeeId_idx" ON "EmployeePermission"("employeeId");
ALTER TABLE "EmployeePermission" ADD CONSTRAINT "EmployeePermission_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Task" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "input" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "result" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Task_teamId_idx" ON "Task"("teamId");
CREATE INDEX "Task_employeeId_idx" ON "Task"("employeeId");
CREATE INDEX "Task_createdBy_idx" ON "Task"("createdBy");
ALTER TABLE "Task" ADD CONSTRAINT "Task_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "DigitalEmployee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TaskExecution" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "runId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "error" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "TaskExecution_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TaskExecution_taskId_idx" ON "TaskExecution"("taskId");
CREATE INDEX "TaskExecution_runId_idx" ON "TaskExecution"("runId");
ALTER TABLE "TaskExecution" ADD CONSTRAINT "TaskExecution_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "KnowledgeBase" (
  "id" TEXT NOT NULL,
  "teamId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "collectionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "KnowledgeBase_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "KnowledgeBase_teamId_idx" ON "KnowledgeBase"("teamId");
ALTER TABLE "KnowledgeBase" ADD CONSTRAINT "KnowledgeBase_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
