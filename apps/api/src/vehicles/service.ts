import { and, asc, count, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { VehicleVariant, VehicleVariantInput, VehicleVariantSummary } from '@tint/shared-types';
import type { vehicleQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { materials } from '../database/materials-schema.js';
import { vehicleMakes, vehicleModels, vehicleVariants, vehicleWindows } from '../database/vehicles-schema.js';

type Db = DatabaseConnection['db'];

export class VehicleError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

const variantSelection = {
  id: vehicleVariants.id,
  makeName: vehicleMakes.name,
  modelName: vehicleModels.name,
  modelId: vehicleVariants.modelId,
  name: vehicleVariants.name,
  generation: vehicleVariants.generation,
  body: vehicleVariants.body,
  yearFrom: vehicleVariants.yearFrom,
  yearTo: vehicleVariants.yearTo,
  windowCount: sql<number>`(select count(*) from ${vehicleWindows} where ${vehicleWindows.variantId} = ${vehicleVariants.id})`,
  optionalCount: sql<number>`(select count(*) from ${vehicleWindows}
    where ${vehicleWindows.variantId} = ${vehicleVariants.id} and ${vehicleWindows.optional} = 1)`,
};

export function listVariants(db: Db, query: z.infer<typeof vehicleQuerySchema>) {
  const where = and(
    search(query.q, sql`concat_ws(' ', ${vehicleMakes.name}, ${vehicleModels.name}, ${vehicleVariants.name})`,
      vehicleVariants.generation, sql`cast(${vehicleVariants.yearFrom} as text)`, sql`cast(${vehicleVariants.yearTo} as text)`),
    query.body ? eq(vehicleVariants.body, query.body) : undefined,
    query.year ? lte(vehicleVariants.yearFrom, query.year) : undefined,
    query.year ? gte(vehicleVariants.yearTo, query.year) : undefined,
  );
  const items = db.select(variantSelection).from(vehicleVariants)
    .innerJoin(vehicleModels, eq(vehicleVariants.modelId, vehicleModels.id))
    .innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
    .where(where).orderBy(sql`lower(${vehicleMakes.name})`, sql`lower(${vehicleModels.name})`, asc(vehicleVariants.yearFrom), asc(vehicleVariants.id))
    .limit(query.pageSize).offset(offset(query)).all() satisfies VehicleVariantSummary[];
  const total = db.select({ total: count() }).from(vehicleVariants)
    .innerJoin(vehicleModels, eq(vehicleVariants.modelId, vehicleModels.id))
    .innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
    .where(where).get()?.total ?? 0;
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export function getVariant(db: Db, id: number): VehicleVariant {
  return db.transaction((tx) => {
    const row = tx.select({
      ...variantSelection, imageUrl: vehicleVariants.imageUrl, notes: vehicleVariants.notes, revision: vehicleVariants.revision,
    }).from(vehicleVariants)
      .innerJoin(vehicleModels, eq(vehicleVariants.modelId, vehicleModels.id))
      .innerJoin(vehicleMakes, eq(vehicleModels.makeId, vehicleMakes.id))
      .where(eq(vehicleVariants.id, id)).get();
    if (!row) throw new VehicleError(404, 'The vehicle template was not found.');

    const windows = tx.select({
      id: vehicleWindows.id, name: vehicleWindows.name, position: vehicleWindows.position,
      widthMm: vehicleWindows.widthMm, heightMm: vehicleWindows.heightMm, quantity: vehicleWindows.quantity,
      allowanceMm: vehicleWindows.allowanceMm, optional: vehicleWindows.optional,
      filmId: vehicleWindows.filmId, filmName: materials.name, vltBasisPoints: vehicleWindows.vltBasisPoints,
    }).from(vehicleWindows).leftJoin(materials, eq(vehicleWindows.filmId, materials.id))
      .where(eq(vehicleWindows.variantId, id)).orderBy(asc(vehicleWindows.sortOrder), asc(vehicleWindows.id)).all();
    return { ...row, windows };
  });
}

export function saveVariant(db: Db, input: VehicleVariantInput, previous?: { id: number; revision: number }) {
  const { windows, ...metadata } = input;
  return db.transaction((tx) => {
    const savedWindowIds = previous
      ? tx.select({ id: vehicleWindows.id }).from(vehicleWindows).where(eq(vehicleWindows.variantId, previous.id)).all().map(({ id }) => id)
      : [];
    const includedIds = windows.flatMap(({ id }) => id === null ? [] : [id]);
    if (previous) {
      const existing = tx.select({ revision: vehicleVariants.revision }).from(vehicleVariants)
        .where(eq(vehicleVariants.id, previous.id)).get();
      if (!existing) throw new VehicleError(404, 'The vehicle template was not found.');
      if (existing.revision !== previous.revision) {
        throw new VehicleError(409, 'This template changed in another session. Reopen it to edit the latest measurements.');
      }
    }
    if (includedIds.some((id) => !savedWindowIds.includes(id))) {
      throw new VehicleError(400, 'Every saved measurement must belong to the edited template.');
    }

    const filmIds = [...new Set(windows.flatMap(({ filmId }) => filmId === null ? [] : [filmId]))];
    if (filmIds.length) {
      const films = tx.select({ id: materials.id }).from(materials)
        .where(and(inArray(materials.id, filmIds), eq(materials.kind, 'film'))).all();
      if (films.length !== filmIds.length) throw new VehicleError(400, 'Choose a tint film from Materials for each assigned window.');
    }

    let variantId: number;
    if (previous) {
      variantId = previous.id;
      tx.update(vehicleVariants).set({ ...metadata, revision: previous.revision + 1 })
        .where(eq(vehicleVariants.id, variantId)).run();
    } else {
      variantId = tx.insert(vehicleVariants).values(metadata).returning({ id: vehicleVariants.id }).get().id;
    }

    const removed = savedWindowIds.filter((id) => !includedIds.includes(id));
    if (removed.length) tx.delete(vehicleWindows).where(inArray(vehicleWindows.id, removed)).run();
    for (const [sortOrder, { id, ...window }] of windows.entries()) {
      if (id === null) tx.insert(vehicleWindows).values({ ...window, variantId, sortOrder }).run();
      else tx.update(vehicleWindows).set({ ...window, sortOrder }).where(eq(vehicleWindows.id, id)).run();
    }

    return { id: variantId };
  }, { behavior: 'immediate' });
}
