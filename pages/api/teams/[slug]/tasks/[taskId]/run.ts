import { sendApiError } from '@/lib/ai-workforce/api-error';
import { getCurrentUserWithTeam } from 'models/team';
import { throwIfNotAllowed } from 'models/user';
import type { NextApiRequest, NextApiResponse } from 'next';
import { withTenant } from '@/lib/ai-workforce/tenant';
import { auditEvent } from '@/lib/ai-workforce/audit';
import { buildEmployeeInstructions } from '@/lib/ai-workforce/hermes-mapper';
import { hermesProvider } from '@/lib/ai-workforce/hermes-provider';
import { manusProvider } from '@/lib/ai-workforce/manus-provider';
import { queryCollection } from '@/lib/ai-workforce/knowledge-client';
import {
  isSupportedApprovedTool,
  toolNeedsApproval,
} from '@/lib/ai-workforce/tool-gateway';
import {
  assertValidTransition,
  isTaskState,
} from '@/lib/ai-workforce/task-state-machine';

function idempotencyKeyFrom(req: NextApiRequest): string | null {
  const raw = req.headers['idempotency-key'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const key = value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(key)) {
    const error = new Error('Invalid Idempotency-Key header') as Error & {
      status?: number;
    };
    error.status = 400;
    throw error;
  }
  return key;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST')
    return res.status(405).json({ error: { message: 'Method Not Allowed' } });
  try {
    const user = await getCurrentUserWithTeam(req, res);
    throwIfNotAllowed(user, 'task', 'update');
    const taskId = String(req.query.taskId);
    const idempotencyKey = idempotencyKeyFrom(req);
    const claimed = await withTenant(user.team.id, async (tx) => {
      const task = await tx.task.findFirst({
        where: { id: taskId, teamId: user.team.id },
        include: { employee: { include: { tools: true, permissions: true } } },
      });
      if (!task) return { notFound: true as const };

      if (idempotencyKey) {
        const existing = await tx.taskExecution.findFirst({
          where: { taskId: task.id, idempotencyKey },
        });
        if (existing)
          return { idempotent: true as const, task, execution: existing };
      }

      if (task.status !== 'PENDING' || !isTaskState(task.status)) {
        return { conflict: true as const };
      }
      assertValidTransition(task.status, 'STARTING');
      const changed = await tx.task.updateMany({
        where: { id: task.id, teamId: user.team.id, status: 'PENDING' },
        data: { status: 'STARTING', result: null, completedAt: null },
      });
      if (changed.count !== 1) return { conflict: true as const };
      const execution = await tx.taskExecution.create({
        data: {
          taskId: task.id,
          idempotencyKey,
          input: task.input,
          status: 'STARTING',
          metadata: { attempt: task.attemptCount + 1 },
        },
      });
      return { task, execution };
    });
    if ('notFound' in claimed)
      return res.status(404).json({ error: { message: 'Task not found' } });
    if ('conflict' in claimed)
      return res.status(409).json({
        error: { message: 'Task is already running or waiting for approval' },
      });
    if ('idempotent' in claimed) {
      return res.status(200).json({
        data: {
          taskId: claimed.task.id,
          executionId: claimed.execution.id,
          runId: claimed.execution.runId,
          status: claimed.execution.status,
          idempotent: true,
        },
      });
    }
    const task = claimed.task;
    const execution = claimed.execution;
    const provider =
      task.executionProvider === 'MANUS' ? manusProvider : hermesProvider;
    const providerName =
      task.executionProvider === 'MANUS' ? 'manus' : 'hermes';
    const enabledTools = task.employee.tools
      .filter((t) => t.enabled)
      .map((t) => t.toolName);

    // Sensitive operations require an explicit structured tool request. We never
    // infer a CRM write merely because an employee has the tool enabled.
    let requestedTool: { name: string; input: Record<string, unknown> } | null =
      null;
    try {
      const candidate = JSON.parse(task.input) as unknown;
      if (
        candidate &&
        typeof candidate === 'object' &&
        !Array.isArray(candidate)
      ) {
        const value = candidate as { tool?: unknown; input?: unknown };
        if (
          typeof value.tool === 'string' &&
          value.input &&
          typeof value.input === 'object' &&
          !Array.isArray(value.input)
        ) {
          requestedTool = {
            name: value.tool,
            input: value.input as Record<string, unknown>,
          };
        }
      }
    } catch {
      requestedTool = null;
    }
    const sensitiveTool =
      requestedTool &&
      enabledTools.includes(requestedTool.name) &&
      toolNeedsApproval(requestedTool.name)
        ? requestedTool.name
        : null;
    if (sensitiveTool && requestedTool) {
      if (!isSupportedApprovedTool(sensitiveTool)) {
        assertValidTransition('STARTING', 'NEEDS_ATTENTION');
        await withTenant(user.team.id, async (tx) =>
          Promise.all([
            tx.task.update({
              where: { id: task.id },
              data: {
                status: 'NEEDS_ATTENTION',
                result:
                  'The requested sensitive tool is not supported in this beta.',
                completedAt: new Date(),
              },
            }),
            tx.taskExecution.update({
              where: { id: execution.id },
              data: {
                status: 'FAILED',
                error: 'Requested sensitive tool is not supported',
                completedAt: new Date(),
                durationMs: Math.max(
                  0,
                  Date.now() - execution.startedAt.getTime()
                ),
              },
            }),
          ])
        );
        return res.status(400).json({
          error: { message: 'Requested sensitive tool is not supported' },
        });
      }
      assertValidTransition('STARTING', 'WAITING_APPROVAL');
      const approval = await withTenant(user.team.id, async (tx) => {
        const a = await tx.approval.create({
          data: {
            teamId: user.team.id,
            taskId: task.id,
            employeeId: task.employee.id,
            requestedBy: user.id,
            action: sensitiveTool,
            details: JSON.stringify(requestedTool.input),
            reason: `Employee requested sensitive tool ${sensitiveTool}`,
            status: 'PENDING',
          },
        });
        await tx.task.update({
          where: { id: task.id },
          data: { status: 'WAITING_APPROVAL' },
        });
        await tx.taskExecution.update({
          where: { id: execution.id },
          data: { status: 'WAITING_APPROVAL' },
        });
        return a;
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId: task.employee.id,
        taskId: task.id,
        tool: sensitiveTool,
        action: 'Approval Requested',
        status: 'PENDING',
      });
      return res.status(202).json({
        data: {
          taskId: task.id,
          executionId: execution.id,
          status: 'WAITING_APPROVAL',
          approvalId: approval.id,
        },
      });
    }

    let prompt = task.input;
    if (enabledTools.includes('knowledge_search')) {
      const knowledgeBases = await withTenant(user.team.id, (tx) =>
        tx.knowledgeBase.findMany({
          where: { teamId: user.team.id, collectionId: { not: null } },
        })
      );
      const contexts: string[] = [];
      for (const knowledgeBase of knowledgeBases) {
        try {
          const result: any = await queryCollection(
            String(knowledgeBase.collectionId),
            task.input,
            4
          );
          const docs = result?.documents?.[0];
          if (Array.isArray(docs))
            contexts.push(...docs.map((doc: unknown) => String(doc)));
        } catch {
          continue;
        }
      }
      if (contexts.length)
        prompt = `${task.input}\n\nRelevant company knowledge (context only):\n${contexts.slice(0, 8).join('\n---\n')}`;
    }

    const instructions = buildEmployeeInstructions(
      task.employee,
      enabledTools,
      task.employee.permissions.map((p) => p.permission)
    );
    try {
      const run = await provider.createRun({
        prompt:
          task.executionProvider === 'MANUS'
            ? `نفّذ المهمة التالية لصالح Nexa. استخدم المعلومات العامة فقط، وقدّم نتيجة واضحة وروابط المصادر عند إجراء بحث. لا تطلب تسجيل دخول، ولا ترسل بريدًا، ولا تنشر أو تنفذ إجراءً خارجيًا.

${task.input}`
            : prompt,
        instructions: task.executionProvider === 'MANUS' ? null : instructions,
        model: task.executionProvider === 'MANUS' ? null : task.employee.model,
        sessionKey: `team:${user.team.id}:employee:${task.employee.id}`,
        title: task.title,
      });
      if (!run.runId) throw new Error('AI provider did not return a run id');
      assertValidTransition('STARTING', 'RUNNING');
      await withTenant(user.team.id, async (tx) => {
        await tx.task.update({
          where: { id: task.id },
          data: { status: 'RUNNING' },
        });
        await tx.taskExecution.update({
          where: { id: execution.id },
          data: {
            status: 'RUNNING',
            runId: run.runId,
            metadata: { provider: providerName },
          },
        });
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId: task.employee.id,
        taskId: task.id,
        action: 'Task Started',
        status: 'RUNNING',
      });
      return res.status(202).json({
        data: {
          taskId: task.id,
          executionId: execution.id,
          runId: run.runId,
          status: 'RUNNING',
        },
      });
    } catch (error: any) {
      await withTenant(user.team.id, async (tx) => {
        await tx.task.update({
          where: { id: task.id },
          data: {
            status: 'NEEDS_ATTENTION',
            result: 'Task could not be started. Please retry later.',
            completedAt: new Date(),
          },
        });
        await tx.taskExecution.update({
          where: { id: execution.id },
          data: {
            status: 'FAILED',
            error: 'AI provider failed to start the run',
            completedAt: new Date(),
            durationMs: Math.max(0, Date.now() - execution.startedAt.getTime()),
          },
        });
      });
      console.error('Hermes task start failed', {
        taskId: task.id,
        executionId: execution.id,
        error,
      });
      await auditEvent({
        teamId: user.team.id,
        actorId: user.id,
        employeeId: task.employee.id,
        taskId: task.id,
        action: 'Task Failed',
        status: 'FAILED',
        metadata: { provider: providerName, stage: 'start' },
      });
      return res.status(502).json({ error: { message: 'AI provider failed' } });
    }
  } catch (error: any) {
    return sendApiError(req, res, error, 'Failed to start task');
  }
}
