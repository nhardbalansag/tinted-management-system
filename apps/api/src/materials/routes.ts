import { and, asc, count, eq, or, sql } from 'drizzle-orm';
import type { SQLWrapper } from 'drizzle-orm';
import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import { calculateMaterialCosting } from '@tint/calculation-engine';
import type { Material, MaterialInput } from '@tint/shared-types';
import {
  catalogIdSchema, catalogQuerySchema, categoryInputSchema, materialInputSchema, materialQuerySchema, supplierInputSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { materialCategories, materials, suppliers } from '../database/materials-schema.js';

class CatalogError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new CatalogError(400, result.error.issues[0]?.message ?? 'Check the catalog details.');
}

function search(query: string, ...fields: SQLWrapper[]) {
  if (!query) return undefined;
  const pattern = '%' + query.replace(/[!%_]/g, (character) => '!' + character) + '%';
  return or(...fields.map((field) => sql`${field} LIKE ${pattern} ESCAPE '!'`));
}

type PageQuery = { page: number; pageSize: number };

function offset({ page, pageSize }: PageQuery) {
  return (page - 1) * pageSize;
}

function getSqliteCode(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  if ('code' in error && typeof error.code === 'string') return error.code;
  return getSqliteCode(error.cause);
}

interface Writes<T> {
  create(input: T): { id: number };
  update(id: number, input: T): { changes: number };
  remove(id: number): { changes: number };
}

function addWriteRoutes<T>(router: Router, path: string, schema: ZodType<T>, writes: Writes<T>, label: string) {
  const recordPath = path === '/' ? '/:id' : path + '/:id';

  function save<R>(action: () => R): R {
    try {
      return action();
    } catch (error) {
      const code = getSqliteCode(error);
      if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new CatalogError(409, label === 'Material' ? 'That material code is already in use.' : label + ' name is already in use.');
      }
      if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        throw new CatalogError(400, 'Choose a category and supplier that still exist.');
      }
      throw error;
    }
  }

  function recordId(value: unknown) {
    return parse(catalogIdSchema, typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : undefined);
  }

  router.post(path, (req, res) => {
    const input = parse(schema, req.body);
    res.status(201).json(save(() => writes.create(input)));
  });
  router.put(recordPath, (req, res) => {
    const id = recordId(req.params.id);
    const input = parse(schema, req.body);
    if (!save(() => writes.update(id, input)).changes) throw new CatalogError(404, label + ' was not found.');
    res.sendStatus(204);
  });
  router.delete(recordPath, (req, res) => {
    const id = recordId(req.params.id);
    try {
      if (!writes.remove(id).changes) throw new CatalogError(404, label + ' was not found.');
    } catch (error) {
      if (getSqliteCode(error) === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        throw new CatalogError(409, label + ' is still used by another record.');
      }
      throw error;
    }
    res.sendStatus(204);
  });
}

export function createMaterialsRouter(db: DatabaseConnection['db']) {
  const router = Router();

  router.get('/options', (_req, res) => {
    res.json({
      categories: db.select().from(materialCategories).orderBy(sql`lower(${materialCategories.name})`).all(),
      suppliers: db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers)
        .orderBy(sql`lower(${suppliers.name})`).all(),
    });
  });

  router.get('/categories', (req, res) => {
    const query = parse(catalogQuerySchema, req.query);
    const where = search(query.q, materialCategories.name);
    const items = db.select().from(materialCategories).where(where)
      .orderBy(sql`lower(${materialCategories.name})`, asc(materialCategories.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = db.select({ count: count() }).from(materialCategories).where(where).get()?.count ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  addWriteRoutes(router, '/categories', categoryInputSchema, {
    create: (input) => db.insert(materialCategories).values(input).returning({ id: materialCategories.id }).get(),
    update: (id, input) => db.update(materialCategories).set(input).where(eq(materialCategories.id, id)).run(),
    remove: (id) => db.delete(materialCategories).where(eq(materialCategories.id, id)).run(),
  }, 'Category');

  router.get('/suppliers', (req, res) => {
    const query = parse(catalogQuerySchema, req.query);
    const where = search(query.q, suppliers.name, suppliers.contactName, suppliers.email, suppliers.phone);
    const items = db.select().from(suppliers).where(where)
      .orderBy(sql`lower(${suppliers.name})`, asc(suppliers.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = db.select({ count: count() }).from(suppliers).where(where).get()?.count ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  addWriteRoutes(router, '/suppliers', supplierInputSchema, {
    create: (input) => db.insert(suppliers).values(input).returning({ id: suppliers.id }).get(),
    update: (id, input) => db.update(suppliers).set(input).where(eq(suppliers.id, id)).run(),
    remove: (id) => db.delete(suppliers).where(eq(suppliers.id, id)).run(),
  }, 'Supplier');

  router.get('/', (req, res) => {
    const query = parse(materialQuerySchema, req.query);
    const where = and(
      query.kind ? eq(materials.kind, query.kind) : undefined,
      search(query.q, materials.code, materials.name, materials.brand),
    );
    const rows = db.select({
      material: materials,
      categoryName: materialCategories.name,
      supplierName: suppliers.name,
    }).from(materials)
      .innerJoin(materialCategories, eq(materials.categoryId, materialCategories.id))
      .leftJoin(suppliers, eq(materials.supplierId, suppliers.id))
      .where(where).orderBy(sql`lower(${materials.name})`, asc(materials.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const items: Material[] = rows.map(({ material, categoryName, supplierName }) => ({
      ...material,
      categoryName,
      supplierName,
      costing: calculateMaterialCosting(material),
    }));
    const total = db.select({ count: count() }).from(materials).where(where).get()?.count ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  addWriteRoutes<MaterialInput>(router, '/', materialInputSchema, {
    create: (input) => db.insert(materials).values(input).returning({ id: materials.id }).get(),
    update: (id, input) => db.update(materials).set(input).where(eq(materials.id, id)).run(),
    remove: (id) => db.delete(materials).where(eq(materials.id, id)).run(),
  }, 'Material');

  const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof CatalogError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    next(error);
  };
  router.use(handleError);
  return router;
}
