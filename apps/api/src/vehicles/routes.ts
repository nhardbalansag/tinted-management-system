import { asc, count, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import type { VehicleOptions } from '@tint/shared-types';
import {
  catalogIdSchema, catalogQuerySchema, makeInputSchema, modelInputSchema, variantInputSchema, variantUpdateSchema, vehicleQuerySchema,
} from '@tint/validation';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { materials } from '../database/materials-schema.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { vehicleMakes, vehicleModels, vehicleVariants } from '../database/vehicles-schema.js';
import { vehiclePatternFile } from './pattern.js';
import { getVariant, listVariants, saveVariant, VehicleError } from './service.js';

function parse<T>(schema: ZodType<T>, raw: unknown) {
  const result = schema.safeParse(raw);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const prefix = typeof issue?.path[1] === 'number' ? 'Window ' + (issue.path[1] + 1) + '. ' : '';
  throw new VehicleError(400, prefix + (issue?.message ?? 'Check the vehicle details.'));
}

function recordId(raw: unknown) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) throw new VehicleError(400, 'Invalid vehicle record ID.');
  return parse(catalogIdSchema, Number(raw));
}

function write<T>(action: () => T, messages: { duplicate?: string; reference?: string; deleting?: boolean }) {
  try {
    return action();
  } catch (error) {
    const code = getSqliteCode(error);
    if (code === 'SQLITE_CONSTRAINT_UNIQUE' && messages.duplicate) throw new VehicleError(409, messages.duplicate);
    if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY' && messages.reference) {
      throw new VehicleError(messages.deleting ? 409 : 400, messages.reference);
    }
    throw error;
  }
}

function addDirectoryWrites<T>(router: Router, path: string, label: string, schema: ZodType<T>, operations: {
  create(input: T): { id: number };
  update(id: number, input: T): { changes: number };
  remove(id: number): { changes: number };
}) {
  const messages = {
    duplicate: label === 'Make' ? 'That make already exists.' : 'That model already exists for this make.',
    reference: 'Choose an existing make.',
  };

  router.post(path, (req, res) => {
    const input = parse(schema, req.body);
    res.status(201).json(write(() => operations.create(input), messages));
  });
  router.put(path + '/:id', (req, res) => {
    const id = recordId(req.params.id);
    const input = parse(schema, req.body);
    if (!write(() => operations.update(id, input), messages).changes) throw new VehicleError(404, label + ' was not found.');
    res.sendStatus(204);
  });
  router.delete(path + '/:id', (req, res) => {
    const id = recordId(req.params.id);
    if (!write(() => operations.remove(id), { reference: label + ' is used by another vehicle record.', deleting: true }).changes) {
      throw new VehicleError(404, label + ' was not found.');
    }
    res.sendStatus(204);
  });
}

export function createVehiclesRouter(db: DatabaseConnection['db']) {
  const router = Router();
  const modelSelection = { id: vehicleModels.id, name: vehicleModels.name, makeId: vehicleModels.makeId, makeName: vehicleMakes.name };
  const byMake = sql`lower(${vehicleMakes.name})`;
  const byModel = sql`lower(${vehicleModels.name})`;
  const messages = { duplicate: 'That vehicle template already exists.', reference: 'Choose an existing vehicle model and tint film.' };

  router.get('/options', (_req, res) => {
    const options: VehicleOptions = {
      makes: db.select().from(vehicleMakes).orderBy(byMake, asc(vehicleMakes.id)).all(),
      models: db.select(modelSelection).from(vehicleModels).innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
        .orderBy(byMake, byModel, asc(vehicleModels.id)).all(),
      films: db.select({ id: materials.id, name: materials.name, code: materials.code, vltBasisPoints: materials.vltBasisPoints })
        .from(materials).where(eq(materials.kind, 'film')).orderBy(sql`lower(${materials.name})`, asc(materials.id)).all(),
    };
    res.json(options);
  });

  router.get('/makes', (req, res) => {
    const query = parse(catalogQuerySchema, req.query);
    const where = search(query.q, vehicleMakes.name);
    const items = db.select().from(vehicleMakes).where(where).orderBy(byMake, asc(vehicleMakes.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = db.select({ total: count() }).from(vehicleMakes).where(where).get()?.total ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  addDirectoryWrites(router, '/makes', 'Make', makeInputSchema, {
    create: (values) => db.insert(vehicleMakes).values(values).returning({ id: vehicleMakes.id }).get(),
    update: (id, values) => db.update(vehicleMakes).set(values).where(eq(vehicleMakes.id, id)).run(),
    remove: (id) => db.delete(vehicleMakes).where(eq(vehicleMakes.id, id)).run(),
  });

  router.get('/models', (req, res) => {
    const query = parse(catalogQuerySchema, req.query);
    const where = search(query.q, sql`concat_ws(' ', ${vehicleMakes.name}, ${vehicleModels.name})`);
    const items = db.select(modelSelection).from(vehicleModels).innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
      .where(where).orderBy(byMake, byModel, asc(vehicleModels.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = db.select({ total: count() }).from(vehicleModels).innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
      .where(where).get()?.total ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  addDirectoryWrites(router, '/models', 'Model', modelInputSchema, {
    create: (values) => db.insert(vehicleModels).values(values).returning({ id: vehicleModels.id }).get(),
    update: (id, values) => db.update(vehicleModels).set(values).where(eq(vehicleModels.id, id)).run(),
    remove: (id) => db.delete(vehicleModels).where(eq(vehicleModels.id, id)).run(),
  });

  router.get('/templates', (req, res) => { res.json(listVariants(db, parse(vehicleQuerySchema, req.query))); });
  router.get('/templates/:id', (req, res) => { res.json(getVariant(db, recordId(req.params.id))); });
  router.get('/templates/:id/pattern/:revision', (req, res) => {
    const file = vehiclePatternFile(getVariant(db, recordId(req.params.id)), recordId(req.params.revision));
    res.attachment('vehicle-pattern-' + file.template.id + '-r' + file.template.revision + '.json').json(file);
  });
  router.post('/templates', (req, res) => {
    const values = parse(variantInputSchema, req.body);
    res.status(201).json(write(() => saveVariant(db, values), messages));
  });
  router.put('/templates/:id', (req, res) => {
    const id = recordId(req.params.id);
    const { revision, ...input } = parse(variantUpdateSchema, req.body);
    res.json(write(() => saveVariant(db, input, { id, revision }), messages));
  });
  router.delete('/templates/:id', (req, res) => {
    const id = recordId(req.params.id);
    const deleted = write(() => db.delete(vehicleVariants).where(eq(vehicleVariants.id, id)).run(), {
      reference: 'This template is used by another record.', deleting: true,
    });
    if (!deleted.changes) throw new VehicleError(404, 'The vehicle template was not found.');
    res.sendStatus(204);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof VehicleError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    next(error);
  };
  router.use(onError);
  return router;
}
