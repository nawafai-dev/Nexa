import { randomUUID } from 'node:crypto';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { prisma } from '@/lib/prisma';

const describeWithDatabase = process.env.DATABASE_URL
  ? describe
  : describe.skip;

describeWithDatabase(
  'Nexa employee and usage lifecycle with PostgreSQL',
  () => {
    const teamA = randomUUID();
    const teamB = randomUUID();
    const templateA = randomUUID();
    const employeeA = randomUUID();
    const employeeB = randomUUID();
    const taskA = randomUUID();
    const taskB = randomUUID();

    beforeAll(async () => {
      await prisma.team.createMany({
        data: [
          {
            id: teamA,
            name: 'Employee Usage Team A',
            slug: `employee-a-${teamA}`,
          },
          {
            id: teamB,
            name: 'Employee Usage Team B',
            slug: `employee-b-${teamB}`,
          },
        ],
      });

      await withTenant(teamA, async (tx) => {
        await tx.employeeTemplate.create({
          data: {
            id: templateA,
            teamId: teamA,
            name: 'Research template',
            role: 'Researcher',
            goal: 'Prepare safe research summaries',
            tools: ['knowledge_search'],
            permissions: ['knowledge_search'],
          },
        });
        await tx.digitalEmployee.create({
          data: {
            id: employeeA,
            teamId: teamA,
            templateId: templateA,
            name: 'Research employee',
            role: 'Researcher',
            goal: 'Prepare safe research summaries',
            tools: {
              create: [{ toolName: 'knowledge_search', enabled: true }],
            },
            permissions: {
              create: [{ permission: 'knowledge_search' }],
            },
          },
        });
        await tx.task.create({
          data: {
            id: taskA,
            teamId: teamA,
            employeeId: employeeA,
            title: 'Usage task A',
            input: 'Summarize onboarding knowledge',
            createdBy: 'employee-usage-test',
          },
        });
        await tx.usageRecord.create({
          data: {
            teamId: teamA,
            employeeId: employeeA,
            taskId: taskA,
            model: 'test-model',
            inputTokens: 20,
            outputTokens: 30,
            estimatedCost: 0.001,
          },
        });
      });

      await withTenant(teamB, async (tx) => {
        await tx.digitalEmployee.create({
          data: {
            id: employeeB,
            teamId: teamB,
            name: 'Other employee',
            role: 'Tester',
            goal: 'Keep tenant data isolated',
          },
        });
        await tx.task.create({
          data: {
            id: taskB,
            teamId: teamB,
            employeeId: employeeB,
            title: 'Usage task B',
            input: 'Tenant B task',
            createdBy: 'employee-usage-test',
          },
        });
      });
    });

    afterAll(async () => {
      await prisma.team.deleteMany({ where: { id: { in: [teamA, teamB] } } });
      await prisma.$disconnect();
    });

    test('creates an employee from a team template with tools and permissions, then disables it', async () => {
      const initial = await withTenant(teamA, (tx) =>
        tx.digitalEmployee.findFirstOrThrow({
          where: { id: employeeA },
          include: { template: true, tools: true, permissions: true },
        })
      );
      expect(initial.template?.id).toBe(templateA);
      expect(initial.tools).toMatchObject([
        { toolName: 'knowledge_search', enabled: true },
      ]);
      expect(initial.permissions).toMatchObject([
        { permission: 'knowledge_search' },
      ]);

      await withTenant(teamA, (tx) =>
        tx.digitalEmployee.update({
          where: { id: employeeA },
          data: { status: 'disabled', role: 'Disabled researcher' },
        })
      );
      const disabled = await withTenant(teamA, (tx) =>
        tx.digitalEmployee.findFirstOrThrow({ where: { id: employeeA } })
      );
      expect(disabled.status).toBe('disabled');
      expect(disabled.role).toBe('Disabled researcher');
    });

    test('ties usage to the correct team, employee, and task and blocks cross-tenant access', async () => {
      const usage = await withTenant(teamA, (tx) =>
        tx.usageRecord.findFirstOrThrow({ where: { taskId: taskA } })
      );
      expect(usage).toMatchObject({
        teamId: teamA,
        employeeId: employeeA,
        taskId: taskA,
        inputTokens: 20,
        outputTokens: 30,
      });

      const crossTenant = await withTenant(teamB, async (tx) => ({
        employee: await tx.digitalEmployee.findFirst({
          where: { id: employeeA },
        }),
        task: await tx.task.findFirst({ where: { id: taskA } }),
        usage: await tx.usageRecord.findFirst({ where: { taskId: taskA } }),
        usageUpdate: await tx.usageRecord.updateMany({
          where: { taskId: taskA },
          data: { inputTokens: 999 },
        }),
      }));
      expect(crossTenant.employee).toBeNull();
      expect(crossTenant.task).toBeNull();
      expect(crossTenant.usage).toBeNull();
      expect(crossTenant.usageUpdate.count).toBe(0);
    });
  }
);
