import { sendApiError } from '@/lib/ai-workforce/api-error';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { approvalDecisionSchema } from '@/lib/ai-workforce/validation';
import { executeApprovedTool } from '@/lib/ai-workforce/tool-gateway';
import { auditEvent } from '@/lib/ai-workforce/audit';
import { assertValidTransition } from '@/lib/ai-workforce/task-state-machine';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const user = await getCurrentUserWithTeam(req, res);
    const id = String(req.query.approvalId);
    if (req.method === 'GET') {
      throwIfNotAllowed(user, 'approval', 'read');
      const data = await withTenant(user.team.id, (tx) =>
        tx.approval.findFirst({
          where: { id, teamId: user.team.id },
          include: { employee: true, task: true },
        })
      );
      if (!data)
        return res
          .status(404)
          .json({ error: { message: 'Approval not found' } });
      return res.status(200).json({ data });
    }
    if (req.method !== 'POST')
      return res.status(405).json({ error: { message: 'Method Not Allowed' } });
    throwIfNotAllowed(user, 'approval', 'update');
    const parsed = approvalDecisionSchema.safeParse(req.body || {});
    if (!parsed.success)
      return res.status(400).json({
        error: {
          message: parsed.error.issues[0]?.message || 'Invalid decision',
        },
      });

    const approval = await withTenant(user.team.id, (tx) =>
      tx.approval.findFirst({ where: { id, teamId: user.team.id } })
    );
    if (!approval)
      return res.status(404).json({ error: { message: 'Approval not found' } });
    if (approval.status !== 'PENDING')
      return res
        .status(409)
        .json({ error: { message: 'Approval is no longer pending' } });

    if (parsed.data.decision === 'APPROVED') {
      // Atomically claim the approval so concurrent approvers cannot execute it twice.
      const claimed = await withTenant(user.team.id, async (tx) => {
        const result = await tx.approval.updateMany({
          where: { id, teamId: user.team.id, status: 'PENDING' },
          data: {
            status: 'APPROVED',
            decidedBy: user.id,
            decidedAt: new Date(),
            reason: parsed.data.reason || approval.reason,
          },
        });
        return result.count === 1;
      });
      if (!claimed)
        return res
          .status(409)
          .json({ error: { message: 'Approval is no longer pending' } });

      let input: Record<string, unknown>;
      try {
        const details = JSON.parse(approval.details) as unknown;
        const candidate =
          details && typeof details === 'object' && 'input' in details
            ? (details as { input?: unknown }).input
            : details;
        if (
          candidate &&
          typeof candidate === 'object' &&
          !Array.isArray(candidate)
        ) {
          input = candidate as Record<string, unknown>;
        } else if (typeof candidate === 'string') {
          const parsedInput = JSON.parse(candidate) as unknown;
          if (
            !parsedInput ||
            typeof parsedInput !== 'object' ||
            Array.isArray(parsedInput)
          )
            throw new Error('Invalid input');
          input = parsedInput as Record<string, unknown>;
        } else throw new Error('Invalid input');
      } catch {
        assertValidTransition('WAITING_APPROVAL', 'NEEDS_ATTENTION');
        await withTenant(user.team.id, (tx) =>
          Promise.all([
            tx.approval.update({
              where: { id },
              data: {
                status: 'REJECTED',
                decidedBy: user.id,
                decidedAt: new Date(),
                reason: 'Invalid approved tool input',
              },
            }),
            tx.task.update({
              where: { id: approval.taskId, teamId: user.team.id },
              data: {
                status: 'NEEDS_ATTENTION',
                completedAt: new Date(),
                result: 'Approved tool input was invalid',
              },
            }),
            tx.taskExecution.updateMany({
              where: { taskId: approval.taskId, status: 'WAITING_APPROVAL' },
              data: {
                status: 'FAILED',
                completedAt: new Date(),
                error: 'Approved tool input was invalid',
              },
            }),
          ])
        );
        return res
          .status(400)
          .json({ error: { message: 'Approved tool input is invalid' } });
      }

      try {
        assertValidTransition('WAITING_APPROVAL', 'COMPLETED');
        const toolResult = await executeApprovedTool(
          {
            teamId: user.team.id,
            employeeId: approval.employeeId,
            actorId: user.id,
            taskId: approval.taskId,
          },
          approval.action,
          input
        );
        const result = await withTenant(user.team.id, async (tx) =>
          Promise.all([
            tx.task.update({
              where: { id: approval.taskId, teamId: user.team.id },
              data: {
                status: 'COMPLETED',
                result: JSON.stringify(toolResult),
                completedAt: new Date(),
              },
            }),
            tx.taskExecution.updateMany({
              where: { taskId: approval.taskId, status: 'WAITING_APPROVAL' },
              data: {
                status: 'COMPLETED',
                result: JSON.stringify(toolResult),
                completedAt: new Date(),
                metadata: { approvedTool: approval.action },
              },
            }),
          ])
        );
        await auditEvent({
          teamId: user.team.id,
          actorId: user.id,
          employeeId: approval.employeeId,
          taskId: approval.taskId,
          tool: approval.action,
          action: 'Approval Approved',
          status: 'SUCCESS',
        });
        return res.status(200).json({
          data: {
            approval: { ...approval, status: 'APPROVED', decidedBy: user.id },
            task: result[0],
            toolResult,
          },
        });
      } catch (error: any) {
        assertValidTransition('WAITING_APPROVAL', 'NEEDS_ATTENTION');
        console.error('Approved task tool execution failed', {
          approvalId: id,
          taskId: approval.taskId,
          error,
        });
        await withTenant(user.team.id, async (tx) =>
          Promise.all([
            tx.approval.update({
              where: { id },
              data: {
                status: 'CANCELLED',
                decidedBy: user.id,
                decidedAt: new Date(),
                reason: 'Approval granted but tool execution failed',
              },
            }),
            tx.task.update({
              where: { id: approval.taskId, teamId: user.team.id },
              data: {
                status: 'NEEDS_ATTENTION',
                completedAt: new Date(),
                result: 'Approved operation failed before completion',
              },
            }),
            tx.taskExecution.updateMany({
              where: { taskId: approval.taskId, status: 'WAITING_APPROVAL' },
              data: {
                status: 'FAILED',
                completedAt: new Date(),
                error: 'Approved tool execution failed',
              },
            }),
          ])
        );
        await auditEvent({
          teamId: user.team.id,
          actorId: user.id,
          employeeId: approval.employeeId,
          taskId: approval.taskId,
          tool: approval.action,
          action: 'Approval Approved',
          status: 'FAILED',
          metadata: { approvedTool: approval.action, outcome: 'failed' },
        });
        return res
          .status(502)
          .json({ error: { message: 'Approved tool execution failed' } });
      }
    }

    assertValidTransition('WAITING_APPROVAL', 'NEEDS_ATTENTION');
    const updated = await withTenant(user.team.id, async (tx) =>
      Promise.all([
        tx.approval.update({
          where: { id },
          data: {
            status: parsed.data.decision,
            decidedBy: user.id,
            decidedAt: new Date(),
            reason: parsed.data.reason || approval.reason,
          },
        }),
        tx.task.update({
          where: { id: approval.taskId },
          data: {
            status: 'NEEDS_ATTENTION',
            completedAt: new Date(),
            result:
              parsed.data.reason ||
              `Approval ${parsed.data.decision.toLowerCase()}`,
          },
        }),
        tx.taskExecution.updateMany({
          where: { taskId: approval.taskId, status: 'WAITING_APPROVAL' },
          data: {
            status: 'FAILED',
            completedAt: new Date(),
            error:
              parsed.data.reason ||
              `Approval ${parsed.data.decision.toLowerCase()}`,
          },
        }),
      ])
    );
    await auditEvent({
      teamId: user.team.id,
      actorId: user.id,
      employeeId: approval.employeeId,
      taskId: approval.taskId,
      tool: approval.action,
      action: `Approval ${parsed.data.decision[0] + parsed.data.decision.slice(1).toLowerCase()}`,
      status: parsed.data.decision,
    });
    return res.status(200).json({ data: updated[0] });
  } catch (error: any) {
    return sendApiError(req, res, error, 'Request failed');
  }
}
