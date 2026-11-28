import { sendApiError } from '@/lib/ai-workforce/api-error';
import { auditEvent } from '@/lib/ai-workforce/audit';
import { hermesProvider } from '@/lib/ai-workforce/hermes-provider';
import { manusProvider } from '@/lib/ai-workforce/manus-provider';
import {
  assertValidTransition,
  isTaskState,
  isTerminalTaskState,
  type TaskState,
} from '@/lib/ai-workforce/task-state-machine';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';

const CANCELLABLE_STATES = new Set<TaskState>([
  'PENDING',
  'STARTING',
  'RUNNING',
  'WAITING_APPROVAL',
  'NEEDS_ATTENTION',
]);

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  }

  try {
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'task', 'update');
    const taskId = String(req.query.taskId);
    const task = await withTenant(user.team.id, (tx) =>
      tx.task.findFirst({
        where: { id: taskId, teamId: user.team.id },
        include: {
          executions: { orderBy: { startedAt: 'desc' }, take: 1 },
        },
      })
    );
    if (!task) {
      return res.status(404).json({ error: { message: 'Task not found' } });
    }
    if (!isTaskState(task.status) || isTerminalTaskState(task.status)) {
      return res.status(409).json({
        error: { message: 'Task is already in a terminal state' },
      });
    }
    if (!CANCELLABLE_STATES.has(task.status)) {
      return res.status(409).json({
        error: { message: 'Task cannot be cancelled from its current state' },
      });
    }

    const execution = task.executions[0];
    const provider =
      task.executionProvider === 'MANUS' ? manusProvider : hermesProvider;
    if (task.status === 'RUNNING' && execution?.runId) {
      try {
        await provider.stopRun(execution.runId);
      } catch (error) {
        console.error('Hermes task cancellation failed', {
          taskId,
          executionId: execution.id,
          error,
        });
        return res.status(502).json({
          error: { message: 'AI provider cancellation failed' },
        });
      }
    }

    assertValidTransition(task.status, 'CANCELLED');
    const completedAt = new Date();
    const cancelled = await withTenant(user.team.id, async (tx) => {
      const taskClaim = await tx.task.updateMany({
        where: { id: task.id, teamId: user.team.id, status: task.status },
        data: {
          status: 'CANCELLED',
          result: 'Task was cancelled by an authorized user.',
          completedAt,
        },
      });
      if (taskClaim.count !== 1) return null;

      if (
        execution &&
        ['STARTING', 'RUNNING', 'WAITING_APPROVAL'].includes(execution.status)
      ) {
        await tx.taskExecution.updateMany({
          where: { id: execution.id, status: execution.status },
          data: {
            status: 'CANCELLED',
            error: 'Task was cancelled by an authorized user',
            completedAt,
            durationMs: Math.max(
              0,
              completedAt.getTime() - execution.startedAt.getTime()
            ),
          },
        });
      }
      return tx.task.findFirst({
        where: { id: task.id, teamId: user.team.id },
      });
    });

    if (!cancelled) {
      return res.status(409).json({
        error: { message: 'Task state changed before cancellation completed' },
      });
    }

    await auditEvent({
      teamId: user.team.id,
      actorId: user.id,
      taskId: task.id,
      action: 'Task Cancelled',
      status: 'CANCELLED',
      metadata: { executionId: execution?.id },
    });
    return res.status(200).json({ data: cancelled });
  } catch (error: unknown) {
    return sendApiError(req, res, error, 'Failed to cancel task');
  }
}
