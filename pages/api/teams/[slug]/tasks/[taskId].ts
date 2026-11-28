import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { auditEvent } from '@/lib/ai-workforce/audit';
import { hermesProvider } from '@/lib/ai-workforce/hermes-provider';
import { manusProvider } from '@/lib/ai-workforce/manus-provider';
import {
  assertValidTransition,
  type TaskState,
} from '@/lib/ai-workforce/task-state-machine';

const MAX_POLL_FAILURES = 3;

function normalizeStatus(
  status?: string,
  result?: string,
  error?: string
): TaskState {
  if (result) return 'COMPLETED';
  if (error) return 'FAILED';

  const value = (status || '').toLowerCase();
  if (value.includes('complete') || value === 'done') return 'COMPLETED';
  if (value.includes('fail') || value.includes('error')) return 'FAILED';
  if (value.includes('cancel') || value === 'stopped') return 'CANCELLED';
  return 'RUNNING';
}

function pollFailureCount(metadata: unknown): number {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return 0;
  }
  const value = (metadata as Record<string, unknown>).pollFailures;
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : 0;
}

function metadataWithPollFailures(metadata: unknown, failures: number) {
  const original =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? metadata
      : {};
  return { ...original, pollFailures: failures };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'task', 'read');
    const taskId = String(req.query.taskId);
    const task = await withTenant(user.team.id, (tx) =>
      tx.task.findFirst({
        where: { id: taskId, teamId: user.team.id },
        include: {
          employee: true,
          executions: { orderBy: { startedAt: 'desc' }, take: 1 },
        },
      })
    );
    if (!task)
      return res.status(404).json({ error: { message: 'Task not found' } });

    const execution = task.executions[0];
    const provider =
      task.executionProvider === 'MANUS' ? manusProvider : hermesProvider;
    const providerName =
      task.executionProvider === 'MANUS' ? 'manus' : 'hermes';
    if (execution?.runId && task.status === 'RUNNING') {
      try {
        const run = await provider.getRun(execution.runId);
        const providerStatus = normalizeStatus(
          run.status,
          run.result,
          run.error
        );
        if (providerStatus !== 'RUNNING') {
          const retryableFailure =
            providerStatus === 'FAILED' &&
            task.attemptCount + 1 < task.maxAttempts;
          const nextTaskStatus: TaskState = retryableFailure
            ? 'PENDING'
            : providerStatus;
          assertValidTransition('RUNNING', nextTaskStatus);

          const completedAt = new Date();
          const executionError = run.error
            ? 'AI provider reported a failed run'
            : providerStatus === 'CANCELLED'
              ? 'Task run was cancelled by the provider'
              : null;
          const taskResult =
            run.result ||
            (providerStatus === 'FAILED'
              ? 'Task execution failed. The system will retry if attempts remain.'
              : providerStatus === 'CANCELLED'
                ? 'Task run was cancelled.'
                : null);

          const finalized = await withTenant(user.team.id, async (tx) => {
            // The state condition prevents concurrent poll requests from charging or
            // recording the same completed provider run more than once.
            const taskClaim = await tx.task.updateMany({
              where: { id: task.id, teamId: user.team.id, status: 'RUNNING' },
              data: {
                status: nextTaskStatus,
                result: taskResult,
                completedAt: nextTaskStatus === 'PENDING' ? null : completedAt,
                attemptCount: { increment: 1 },
                nextRetryAt: retryableFailure
                  ? new Date(
                      Date.now() +
                        Math.min(300_000, 2 ** task.attemptCount * 10_000)
                    )
                  : null,
              },
            });
            if (taskClaim.count !== 1) return false;

            await tx.taskExecution.updateMany({
              where: { id: execution.id, taskId: task.id, status: 'RUNNING' },
              data: {
                status: providerStatus,
                result: run.result || null,
                error: executionError,
                completedAt,
                durationMs: Math.max(
                  0,
                  completedAt.getTime() - execution.startedAt.getTime()
                ),
                inputTokens: run.usage?.inputTokens || 0,
                outputTokens: run.usage?.outputTokens || 0,
                estimatedCost: run.usage?.estimatedCost ?? null,
                metadata: { provider: providerName, pollFailures: 0 },
              },
            });
            if (run.usage) {
              await tx.usageRecord.create({
                data: {
                  teamId: user.team.id,
                  employeeId: task.employeeId,
                  taskId: task.id,
                  model: run.usage.model || task.employee.model,
                  inputTokens: run.usage.inputTokens || 0,
                  outputTokens: run.usage.outputTokens || 0,
                  estimatedCost: run.usage.estimatedCost ?? null,
                  metadata: {
                    executionId: execution.id,
                    provider: providerName,
                  },
                },
              });
            }
            return true;
          });

          if (finalized) {
            if (run.error) {
              console.error('Hermes task run failed', {
                taskId,
                executionId: execution.id,
                providerError: run.error,
              });
            }
            await auditEvent({
              teamId: user.team.id,
              actorId: user.id,
              employeeId: task.employeeId,
              taskId: task.id,
              action:
                providerStatus === 'COMPLETED'
                  ? 'Task Completed'
                  : providerStatus === 'CANCELLED'
                    ? 'Task Cancelled'
                    : 'Task Failed',
              status: providerStatus,
              metadata: { executionId: execution.id, provider: providerName },
            });
          }
        }
      } catch (error) {
        const failures = pollFailureCount(execution.metadata) + 1;
        const terminalPollFailure = failures >= MAX_POLL_FAILURES;
        if (terminalPollFailure) {
          assertValidTransition('RUNNING', 'NEEDS_ATTENTION');
          const completedAt = new Date();
          await withTenant(user.team.id, async (tx) => {
            const taskClaim = await tx.task.updateMany({
              where: { id: task.id, teamId: user.team.id, status: 'RUNNING' },
              data: {
                status: 'NEEDS_ATTENTION',
                result:
                  'Task status could not be confirmed. Please review and retry.',
                completedAt,
              },
            });
            if (taskClaim.count !== 1) return;
            await tx.taskExecution.updateMany({
              where: { id: execution.id, status: 'RUNNING' },
              data: {
                status: 'FAILED',
                error: 'Unable to confirm task status with the AI provider',
                completedAt,
                durationMs: Math.max(
                  0,
                  completedAt.getTime() - execution.startedAt.getTime()
                ),
                metadata: metadataWithPollFailures(
                  execution.metadata,
                  failures
                ),
              },
            });
          });
        } else {
          await withTenant(user.team.id, (tx) =>
            tx.taskExecution.updateMany({
              where: { id: execution.id, status: 'RUNNING' },
              data: {
                metadata: metadataWithPollFailures(
                  execution.metadata,
                  failures
                ),
              },
            })
          );
        }
        console.error('Unable to refresh task execution status', {
          taskId,
          executionId: execution.id,
          failures,
          error,
        });
      }
    }

    const fresh = await withTenant(user.team.id, (tx) =>
      tx.task.findFirst({
        where: { id: taskId, teamId: user.team.id },
        include: {
          employee: true,
          executions: { orderBy: { startedAt: 'desc' }, take: 1 },
          usageRecords: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      })
    );
    return res.status(200).json({ data: fresh });
  } catch (error: unknown) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
