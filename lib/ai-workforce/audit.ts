import type { Prisma } from '@prisma/client';
import { withTenant } from './tenant';

export async function auditEvent(input: {
  teamId: string;
  actorId?: string | null;
  employeeId?: string | null;
  taskId?: string | null;
  tool?: string | null;
  action: string;
  status?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  return withTenant(input.teamId, (tx) =>
    tx.auditEvent.create({
      data: {
        teamId: input.teamId,
        actorId: input.actorId ?? null,
        employeeId: input.employeeId ?? null,
        taskId: input.taskId ?? null,
        tool: input.tool ?? null,
        action: input.action,
        status: input.status ?? null,
        metadata: input.metadata ?? {},
      },
    })
  );
}
