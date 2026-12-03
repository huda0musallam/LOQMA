import { getPrisma, type Tx } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuditAction, AuditEntity } from '../../generated/prisma/enums.js';

export interface AuditEntry {
  /** null for system actions such as automatic expiry. */
  actorId: string | null;
  action: AuditAction;
  entityType: AuditEntity;
  entityId: string;
  note?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export const auditRepository = {
  /** Audit entries are written in the same transaction as the change they describe. */
  record: (tx: Tx, entry: AuditEntry) =>
    tx.auditLog.create({
      data: { ...entry, note: entry.note ?? null },
      select: { id: true },
    }),

  list: async (filter: {
    entityType?: AuditEntity;
    entityId?: string;
    skip: number;
    take: number;
  }) => {
    const where: Prisma.AuditLogWhereInput = {
      entityType: filter.entityType,
      entityId: filter.entityId,
    };
    const [items, total] = await Promise.all([
      getPrisma().auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: filter.skip,
        take: filter.take,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          note: true,
          metadata: true,
          createdAt: true,
          actor: { select: { id: true, fullName: true, role: true } },
        },
      }),
      getPrisma().auditLog.count({ where }),
    ]);
    return { items, total };
  },
};
