import { count, desc, eq } from 'drizzle-orm';
import type { AuditEntry, CatalogPage } from '@tint/shared-types';
import type { auditQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset } from './catalog-query.js';
import { auditLogs } from './database/audit-schema.js';
import type { DatabaseConnection } from './database/connection.js';

type Db = DatabaseConnection['db'];
type Event = Pick<AuditEntry, 'action' | 'actor' | 'entity'> & Partial<Pick<AuditEntry, 'entityId' | 'relatedId'>>;

export function appendAudit(db: Pick<Db, 'insert'>, entry: Event) {
  db.insert(auditLogs).values(entry).run();
}

export function listAudit(db: Db, query: z.infer<typeof auditQuerySchema>): CatalogPage<AuditEntry> {
  const where = query.entity ? eq(auditLogs.entity, query.entity) : undefined;
  return db.transaction((tx) => {
    const items = tx.select().from(auditLogs).where(where).orderBy(desc(auditLogs.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(auditLogs).where(where).get()!.total;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}
