import { BetterSQLiteSession } from 'drizzle-orm/better-sqlite3/session';
import { BaseSQLiteDatabase, SQLiteSyncDialect } from 'drizzle-orm/sqlite-core';
import type { Database, SqlValue } from 'sql.js';
import type { DatabaseConnection } from '../../../api/src/database/connection.js';

function sqliteError(error: unknown) {
  if (!(error instanceof Error)) return error;
  const constraint = /^((?:NOT NULL|FOREIGN KEY|UNIQUE|CHECK)) constraint failed/.exec(error.message)?.[1];
  if (constraint) return Object.assign(error, { code: 'SQLITE_CONSTRAINT_' + constraint.replace(' ', '') });
  if (['Inventory history locks the material kind and stock unit.', 'A service package uses this material and stock unit.'].includes(error.message)) {
    return Object.assign(error, { code: 'SQLITE_CONSTRAINT_TRIGGER' });
  }
  return error;
}

function statement(sqlite: Database, sql: string) {
  let positional = false;
  function rows(values: SqlValue[], first: boolean) {
    let query: ReturnType<Database['prepare']> | undefined;
    try {
      query = sqlite.prepare(sql, values);
      const results: (SqlValue[] | Record<string, SqlValue>)[] = [];
      while (query.step()) {
        results.push(positional ? query.get() : query.getAsObject());
        if (first) break;
      }
      return results;
    } catch (error) {
      throw sqliteError(error);
    } finally {
      query?.free();
    }
  }
  const prepared = {
    raw() {
      positional = true;
      return prepared;
    },
    all(...values: SqlValue[]) { return rows(values, false); },
    get(...values: SqlValue[]) { return rows(values, true)[0]; },
    run(...values: SqlValue[]) {
      try {
        sqlite.run(sql, values);
      } catch (error) {
        throw sqliteError(error);
      }
      const changes = sqlite.getRowsModified();
      const lastInsertRowid = Number(sqlite.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0] ?? 0);
      return { changes, lastInsertRowid };
    },
  };
  return prepared;
}

export function workspaceQueries(sqlite: Database): DatabaseConnection['db'] {
  const client = {
    prepare(sql: string) { return statement(sqlite, sql); },
    transaction<Result, Args extends unknown[]>(action: (...args: Args) => Result) {
      const begin = (mode: string) => (...args: Args) => {
        sqlite.run('BEGIN ' + mode);
        try {
          const result = action(...args);
          sqlite.run('COMMIT');
          return result;
        } catch (error) {
          sqlite.run('ROLLBACK');
          throw error;
        }
      };
      return { deferred: begin('DEFERRED'), immediate: begin('IMMEDIATE'), exclusive: begin('EXCLUSIVE') };
    },
  };
  const dialect = new SQLiteSyncDialect();
  // The browser adapter supplies the same statement and transaction operations used by the shared queries.
  const session = new BetterSQLiteSession(client as unknown as DatabaseConnection['sqlite'], dialect, undefined);
  return new BaseSQLiteDatabase('sync', dialect, session, undefined) as DatabaseConnection['db'];
}
