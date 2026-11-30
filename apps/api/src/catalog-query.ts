import { or, sql } from 'drizzle-orm';
import type { SQLWrapper } from 'drizzle-orm';

export function search(query: string, ...fields: SQLWrapper[]) {
  if (!query) return undefined;
  const pattern = '%' + query.replace(/[!%_]/g, (character) => '!' + character) + '%';
  return or(...fields.map((field) => sql`${field} LIKE ${pattern} ESCAPE '!'`));
}

export function offset({ page, pageSize }: { page: number; pageSize: number }) {
  return (page - 1) * pageSize;
}
