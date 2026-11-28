import { randomUUID } from 'node:crypto';
import type { NextApiRequest, NextApiResponse } from 'next';

jest.mock('models/team', () => ({ getCurrentUserWithTeam: jest.fn() }));
jest.mock('models/user', () => ({ throwIfNotAllowed: jest.fn() }));
jest.mock('../../lib/ai-workforce/audit', () => ({ auditEvent: jest.fn() }));
jest.mock('../../lib/ai-workforce/hermes-provider', () => ({
  hermesProvider: {
    createRun: jest.fn(),
    getRun: jest.fn(),
    stopRun: jest.fn(),
  },
}));
jest.mock('../../lib/ai-workforce/tool-gateway', () => ({
  executeApprovedTool: jest.fn(),
  toolNeedsApproval: jest.fn(() => false),
}));

import { prisma } from '@/lib/prisma';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { getCurrentUserWithTeam } from 'models/team';
import { hermesProvider } from '../../lib/ai-workforce/hermes-provider';
import { executeApprovedTool } from '../../lib/ai-workforce/tool-gateway';
import runTaskHandler from '../../pages/api/teams/[slug]/tasks/[taskId]/run';
import taskDetailHandler from '../../pages/api/teams/[slug]/tasks/[taskId]';
import approvalHandler from '../../pages/api/teams/[slug]/approvals/[approvalId]';
import cancelTaskHandler from '../../pages/api/teams/[slug]/tasks/[taskId]/cancel';

const describeWithDatabase = process.env.DATABASE_URL
  ? describe
  : describe.skip;

type TestResponse = NextApiResponse & {
  statusCode: number;
  body: unknown;
};

function createResponse(): TestResponse {
  const response = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return body;
    },
    setHeader: jest.fn(),
  };
  return response as unknown as TestResponse;
}

function postRequest(taskId: string, idempotencyKey?: string): NextApiRequest {
  return {
    method: 'POST',
    query: { slug: 'lifecycle', taskId },
    headers: idempotencyKey ? { 'idempotency-key': idempotencyKey } : {},
  } as unknown as NextApiRequest;
}

function getRequest(taskId: string): NextApiRequest {
  return {
    method: 'GET',
    query: { slug: 'lifecycle', taskId },
    headers: {},
  } as unknown as NextApiRequest;
}

function cancelRequest(taskId: string): NextApiRequest {
  return {
    method: 'POST',
    query: { slug: 'lifecycle', taskId },
    headers: {},
  } as unknown as NextApiRequest;
}

function approvalRequest(
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED'
) {
  return {
    method: 'POST',
    query: { slug: 'lifecycle', approvalId },
    headers: {},
    body: { decision },
  } as unknown as NextApiRequest;
}

describeWithDatabase('Nexa task lifecycle with PostgreSQL', () => {
  const teamId = randomUUID();
  const employeeId = randomUUID();
  const mockedUser = getCurrentUserWithTeam as jest.MockedFunction<
    typeof getCurrentUserWithTeam
  >;
  const createRun = hermesProvider.createRun as jest.Mock;
  const getRun = hermesProvider.getRun as jest.Mock;
  const stopRun = hermesProvider.stopRun as jest.Mock;
  const approvedTool = executeApprovedTool as jest.Mock;

  async function createTask(status = 'PENDING', maxAttempts = 3) {
    const id = randomUUID();
    await withTenant(teamId, (tx) =>
      tx.task.create({
        data: {
          id,
          teamId,
          employeeId,
          title: 'Lifecycle task',
          input: 'Generate a short answer',
          createdBy: 'lifecycle-user',
          status,
          maxAttempts,
        },
      })
    );
    return id;
  }

  async function createWaitingApproval() {
    const taskId = await createTask('WAITING_APPROVAL');
    const approvalId = randomUUID();
    await withTenant(teamId, async (tx) => {
      await tx.taskExecution.create({
        data: {
          taskId,
          status: 'WAITING_APPROVAL',
          input: 'approval input',
        },
      });
      await tx.approval.create({
        data: {
          id: approvalId,
          teamId,
          taskId,
          employeeId,
          action: 'crm_create_company',
          details: JSON.stringify({ name: 'Nexa customer' }),
          status: 'PENDING',
        },
      });
    });
    return { taskId, approvalId };
  }

  beforeAll(async () => {
    await prisma.team.create({
      data: { id: teamId, name: 'Lifecycle Team', slug: `lifecycle-${teamId}` },
    });
    await withTenant(teamId, (tx) =>
      tx.digitalEmployee.create({
        data: {
          id: employeeId,
          teamId,
          name: 'Lifecycle Employee',
          role: 'Tester',
          goal: 'Validate task lifecycle',
        },
      })
    );
    mockedUser.mockResolvedValue({
      id: 'lifecycle-user',
      team: { id: teamId, slug: `lifecycle-${teamId}` },
    } as Awaited<ReturnType<typeof getCurrentUserWithTeam>>);
  });

  beforeEach(() => {
    createRun.mockReset();
    getRun.mockReset();
    stopRun.mockReset();
    approvedTool.mockReset();
  });

  afterAll(async () => {
    await prisma.team.delete({ where: { id: teamId } });
    await prisma.$disconnect();
  });

  test('allows only one concurrent atomic claim and returns 409 to the other request', async () => {
    const taskId = await createTask();
    let resolveRun: (value: {
      runId: string;
      status: string;
    }) => void = () => {};
    let providerStarted: () => void = () => {};
    const providerStartedPromise = new Promise<void>((resolve) => {
      providerStarted = resolve;
    });
    createRun.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          providerStarted();
          resolveRun = resolve;
        })
    );

    const firstResponse = createResponse();
    const firstRequest = runTaskHandler(postRequest(taskId), firstResponse);
    await providerStartedPromise;
    expect(createRun).toHaveBeenCalledTimes(1);

    const secondResponse = createResponse();
    await runTaskHandler(postRequest(taskId), secondResponse);
    expect(secondResponse.statusCode).toBe(409);

    resolveRun({ runId: 'run-concurrent', status: 'RUNNING' });
    await firstRequest;
    expect(firstResponse.statusCode).toBe(202);

    const executions = await withTenant(teamId, (tx) =>
      tx.taskExecution.findMany({ where: { taskId } })
    );
    expect(executions).toHaveLength(1);
  });

  test('replays the same idempotency key without starting or billing a second run', async () => {
    const taskId = await createTask();
    createRun.mockResolvedValue({ runId: 'run-idempotent', status: 'RUNNING' });

    const firstResponse = createResponse();
    await runTaskHandler(postRequest(taskId, 'nexa-retry-001'), firstResponse);
    const secondResponse = createResponse();
    await runTaskHandler(postRequest(taskId, 'nexa-retry-001'), secondResponse);

    expect(firstResponse.statusCode).toBe(202);
    expect(secondResponse.statusCode).toBe(200);
    expect(secondResponse.body).toMatchObject({
      data: { idempotent: true, runId: 'run-idempotent' },
    });
    expect(createRun).toHaveBeenCalledTimes(1);

    const executions = await withTenant(teamId, (tx) =>
      tx.taskExecution.findMany({
        where: { taskId, idempotencyKey: 'nexa-retry-001' },
      })
    );
    expect(executions).toHaveLength(1);
  });

  test('moves RUNNING to COMPLETED and records result, duration, tokens, and cost', async () => {
    const taskId = await createTask('RUNNING');
    const startedAt = new Date(Date.now() - 500);
    await withTenant(teamId, (tx) =>
      tx.taskExecution.create({
        data: {
          taskId,
          status: 'RUNNING',
          runId: 'run-completed',
          input: 'input',
          startedAt,
        },
      })
    );
    getRun.mockResolvedValue({
      runId: 'run-completed',
      status: 'COMPLETED',
      result: 'Completed result',
      usage: {
        inputTokens: 12,
        outputTokens: 34,
        model: 'test-model',
        estimatedCost: 0.00012,
      },
    });

    const response = createResponse();
    await taskDetailHandler(getRequest(taskId), response);
    expect(response.statusCode).toBe(200);

    const data = await withTenant(teamId, async (tx) => ({
      task: await tx.task.findFirstOrThrow({ where: { id: taskId } }),
      execution: await tx.taskExecution.findFirstOrThrow({ where: { taskId } }),
      usage: await tx.usageRecord.findMany({ where: { taskId } }),
    }));
    expect(data.task.status).toBe('COMPLETED');
    expect(data.execution).toMatchObject({
      status: 'COMPLETED',
      result: 'Completed result',
      inputTokens: 12,
      outputTokens: 34,
    });
    expect(data.execution.durationMs).toBeGreaterThanOrEqual(500);
    expect(data.usage).toHaveLength(1);
    expect(Number(data.usage[0].estimatedCost)).toBeCloseTo(0.00012, 8);
  });

  test('moves a non-retryable provider failure to FAILED without returning raw provider details', async () => {
    const taskId = await createTask('RUNNING', 1);
    await withTenant(teamId, (tx) =>
      tx.taskExecution.create({
        data: {
          taskId,
          status: 'RUNNING',
          runId: 'run-failed',
          input: 'input',
        },
      })
    );
    getRun.mockResolvedValue({
      runId: 'run-failed',
      status: 'FAILED',
      error: 'Hermes upstream secret diagnostic must not be exposed',
    });

    const response = createResponse();
    const log = jest.spyOn(console, 'error').mockImplementation();
    await taskDetailHandler(getRequest(taskId), response);
    log.mockRestore();

    const data = await withTenant(teamId, async (tx) => ({
      task: await tx.task.findFirstOrThrow({ where: { id: taskId } }),
      execution: await tx.taskExecution.findFirstOrThrow({ where: { taskId } }),
    }));
    expect(data.task.status).toBe('FAILED');
    expect(data.execution.error).toBe('AI provider reported a failed run');
    expect(JSON.stringify(response.body)).not.toContain(
      'Hermes upstream secret'
    );
  });

  test('returns a retryable provider failure to PENDING and starts a new execution', async () => {
    const taskId = await createTask('RUNNING', 3);
    await withTenant(teamId, (tx) =>
      tx.taskExecution.create({
        data: {
          taskId,
          status: 'RUNNING',
          runId: 'run-retryable-failure',
          input: 'input',
        },
      })
    );
    getRun.mockResolvedValue({
      runId: 'run-retryable-failure',
      status: 'FAILED',
      error: 'retryable provider interruption',
    });

    const failureResponse = createResponse();
    const log = jest.spyOn(console, 'error').mockImplementation();
    await taskDetailHandler(getRequest(taskId), failureResponse);
    log.mockRestore();

    const afterFailure = await withTenant(teamId, (tx) =>
      tx.task.findFirstOrThrow({ where: { id: taskId } })
    );
    expect(afterFailure.status).toBe('PENDING');
    expect(afterFailure.attemptCount).toBe(1);
    expect(afterFailure.nextRetryAt).not.toBeNull();

    createRun.mockResolvedValue({ runId: 'run-retry-2', status: 'RUNNING' });
    const retryResponse = createResponse();
    await runTaskHandler(postRequest(taskId), retryResponse);
    expect(retryResponse.statusCode).toBe(202);

    const executions = await withTenant(teamId, (tx) =>
      tx.taskExecution.findMany({ where: { taskId } })
    );
    expect(executions).toHaveLength(2);
    expect(
      executions.some((execution) => execution.runId === 'run-retry-2')
    ).toBe(true);
  });

  test('completes an approved supported tool and sends rejection to NEEDS_ATTENTION', async () => {
    const approved = await createWaitingApproval();
    approvedTool.mockResolvedValue({ companyId: 'crm-company-1' });

    const approvedResponse = createResponse();
    await approvalHandler(
      approvalRequest(approved.approvalId, 'APPROVED'),
      approvedResponse
    );
    expect(approvedResponse.statusCode).toBe(200);

    const approvedState = await withTenant(teamId, async (tx) => ({
      task: await tx.task.findFirstOrThrow({ where: { id: approved.taskId } }),
      execution: await tx.taskExecution.findFirstOrThrow({
        where: { taskId: approved.taskId },
      }),
    }));
    expect(approvedState.task.status).toBe('COMPLETED');
    expect(approvedState.execution.status).toBe('COMPLETED');

    const rejected = await createWaitingApproval();
    const rejectedResponse = createResponse();
    await approvalHandler(
      approvalRequest(rejected.approvalId, 'REJECTED'),
      rejectedResponse
    );
    expect(rejectedResponse.statusCode).toBe(200);

    const rejectedState = await withTenant(teamId, async (tx) => ({
      approval: await tx.approval.findFirstOrThrow({
        where: { id: rejected.approvalId },
      }),
      task: await tx.task.findFirstOrThrow({ where: { id: rejected.taskId } }),
      execution: await tx.taskExecution.findFirstOrThrow({
        where: { taskId: rejected.taskId },
      }),
    }));
    expect(rejectedState.approval.status).toBe('REJECTED');
    expect(rejectedState.task.status).toBe('NEEDS_ATTENTION');
    expect(rejectedState.execution.status).toBe('FAILED');
  });

  test('keeps an approved tool failure out of COMPLETED and hides raw tool details', async () => {
    const failedTool = await createWaitingApproval();
    approvedTool.mockRejectedValue(
      new Error('tool endpoint password=secret must remain internal')
    );
    const response = createResponse();
    const log = jest.spyOn(console, 'error').mockImplementation();
    await approvalHandler(
      approvalRequest(failedTool.approvalId, 'APPROVED'),
      response
    );
    log.mockRestore();

    expect(response.statusCode).toBe(502);
    expect(JSON.stringify(response.body)).not.toContain('password=secret');
    const state = await withTenant(teamId, async (tx) => ({
      approval: await tx.approval.findFirstOrThrow({
        where: { id: failedTool.approvalId },
      }),
      task: await tx.task.findFirstOrThrow({
        where: { id: failedTool.taskId },
      }),
      execution: await tx.taskExecution.findFirstOrThrow({
        where: { taskId: failedTool.taskId },
      }),
    }));
    expect(state.approval.status).toBe('CANCELLED');
    expect(state.task.status).toBe('NEEDS_ATTENTION');
    expect(state.execution.status).toBe('FAILED');
  });

  test('cancels an authorized running task and its active Hermes execution', async () => {
    const taskId = await createTask('RUNNING');
    await withTenant(teamId, (tx) =>
      tx.taskExecution.create({
        data: {
          taskId,
          status: 'RUNNING',
          runId: 'run-cancelled',
          input: 'input',
        },
      })
    );
    stopRun.mockResolvedValue(undefined);

    const response = createResponse();
    await cancelTaskHandler(cancelRequest(taskId), response);
    expect(response.statusCode).toBe(200);
    expect(stopRun).toHaveBeenCalledWith('run-cancelled');

    const state = await withTenant(teamId, async (tx) => ({
      task: await tx.task.findFirstOrThrow({ where: { id: taskId } }),
      execution: await tx.taskExecution.findFirstOrThrow({ where: { taskId } }),
    }));
    expect(state.task.status).toBe('CANCELLED');
    expect(state.execution.status).toBe('CANCELLED');
  });

  test('does not expose a raw Hermes start error through the run endpoint', async () => {
    const taskId = await createTask();
    createRun.mockRejectedValue(
      new Error('Hermes http://internal.example diagnostic password=secret')
    );
    const response = createResponse();
    const log = jest.spyOn(console, 'error').mockImplementation();
    await runTaskHandler(postRequest(taskId), response);
    log.mockRestore();

    expect(response.statusCode).toBe(502);
    expect(JSON.stringify(response.body)).not.toContain('password=secret');
    const execution = await withTenant(teamId, (tx) =>
      tx.taskExecution.findFirstOrThrow({ where: { taskId } })
    );
    expect(execution.error).toBe('AI provider failed to start the run');
  });
});
