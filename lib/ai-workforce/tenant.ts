import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export async function withTenant<T>(
  tenantId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (
    !tenantId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      tenantId
    )
  ) {
    throw new Error('Invalid tenant context');
  }
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return work(tx);
    },
    { maxWait: 10_000, timeout: 60_000 }
  );
}

export async function setTenantContext(
  tx: Prisma.TransactionClient,
  tenantId: string
) {
  await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
}
