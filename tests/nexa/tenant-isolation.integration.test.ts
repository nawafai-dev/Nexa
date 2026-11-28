import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { withTenant } from '@/lib/ai-workforce/tenant';

const describeWithDatabase = process.env.DATABASE_URL
  ? describe
  : describe.skip;

describeWithDatabase('Nexa tenant isolation with PostgreSQL RLS', () => {
  const teamA = randomUUID();
  const teamB = randomUUID();
  const employeeA = randomUUID();
  const employeeB = randomUUID();
  const taskA = randomUUID();
  const taskB = randomUUID();
  const knowledgeA = randomUUID();
  const knowledgeB = randomUUID();
  const crmA = randomUUID();
  const crmB = randomUUID();
  const approvalA = randomUUID();
  const approvalB = randomUUID();

  beforeAll(async () => {
    await prisma.team.createMany({
      data: [
        {
          id: teamA,
          name: 'Integration Team A',
          slug: `integration-a-${teamA}`,
        },
        {
          id: teamB,
          name: 'Integration Team B',
          slug: `integration-b-${teamB}`,
        },
      ],
    });

    await withTenant(teamA, async (tx) => {
      await tx.digitalEmployee.create({
        data: {
          id: employeeA,
          teamId: teamA,
          name: 'Employee A',
          role: 'Tester',
          goal: 'Validate team A isolation',
        },
      });
      await tx.task.create({
        data: {
          id: taskA,
          teamId: teamA,
          employeeId: employeeA,
          title: 'Task A',
          input: 'Validate isolation',
          createdBy: 'integration-test',
        },
      });
      await tx.knowledgeBase.create({
        data: { id: knowledgeA, teamId: teamA, name: 'Knowledge A' },
      });
      await tx.crmCompany.create({
        data: { id: crmA, teamId: teamA, name: 'Company A' },
      });
      await tx.approval.create({
        data: {
          id: approvalA,
          teamId: teamA,
          taskId: taskA,
          employeeId: employeeA,
          action: 'crm_write',
          details: '{}',
        },
      });
    });

    await withTenant(teamB, async (tx) => {
      await tx.digitalEmployee.create({
        data: {
          id: employeeB,
          teamId: teamB,
          name: 'Employee B',
          role: 'Tester',
          goal: 'Validate team B isolation',
        },
      });
      await tx.task.create({
        data: {
          id: taskB,
          teamId: teamB,
          employeeId: employeeB,
          title: 'Task B',
          input: 'Validate isolation',
          createdBy: 'integration-test',
        },
      });
      await tx.knowledgeBase.create({
        data: { id: knowledgeB, teamId: teamB, name: 'Knowledge B' },
      });
      await tx.crmCompany.create({
        data: { id: crmB, teamId: teamB, name: 'Company B' },
      });
      await tx.approval.create({
        data: {
          id: approvalB,
          teamId: teamB,
          taskId: taskB,
          employeeId: employeeB,
          action: 'crm_write',
          details: '{}',
        },
      });
    });
  });

  afterAll(async () => {
    await prisma.team.deleteMany({ where: { id: { in: [teamA, teamB] } } });
    await prisma.$disconnect();
  });

  test('returns only the active team records for all protected resources', async () => {
    const teamAData = await withTenant(teamA, async (tx) => ({
      employees: await tx.digitalEmployee.findMany(),
      tasks: await tx.task.findMany(),
      knowledgeBases: await tx.knowledgeBase.findMany(),
      companies: await tx.crmCompany.findMany(),
      approvals: await tx.approval.findMany(),
    }));

    expect(teamAData.employees.map((record) => record.id)).toEqual([employeeA]);
    expect(teamAData.tasks.map((record) => record.id)).toEqual([taskA]);
    expect(teamAData.knowledgeBases.map((record) => record.id)).toEqual([
      knowledgeA,
    ]);
    expect(teamAData.companies.map((record) => record.id)).toEqual([crmA]);
    expect(teamAData.approvals.map((record) => record.id)).toEqual([approvalA]);
  });

  test('blocks cross-tenant update and delete operations', async () => {
    const teamAResults = await withTenant(teamA, async (tx) => ({
      employeeUpdate: await tx.digitalEmployee.updateMany({
        where: { id: employeeB },
        data: { role: 'Cross-tenant update' },
      }),
      taskDelete: await tx.task.deleteMany({ where: { id: taskB } }),
      knowledgeUpdate: await tx.knowledgeBase.updateMany({
        where: { id: knowledgeB },
        data: { name: 'Cross-tenant update' },
      }),
      companyDelete: await tx.crmCompany.deleteMany({ where: { id: crmB } }),
      approvalUpdate: await tx.approval.updateMany({
        where: { id: approvalB },
        data: { status: 'APPROVED' },
      }),
    }));

    expect(teamAResults.employeeUpdate.count).toBe(0);
    expect(teamAResults.taskDelete.count).toBe(0);
    expect(teamAResults.knowledgeUpdate.count).toBe(0);
    expect(teamAResults.companyDelete.count).toBe(0);
    expect(teamAResults.approvalUpdate.count).toBe(0);
  });

  test('does not return protected rows without a tenant context', async () => {
    const employees = await prisma.digitalEmployee.findMany({
      where: { id: { in: [employeeA, employeeB] } },
    });
    expect(employees).toHaveLength(0);
  });
});
