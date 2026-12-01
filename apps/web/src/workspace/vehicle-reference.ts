import { and, eq, sql } from 'drizzle-orm';
import type { Router } from 'express';
import { z } from 'zod';
import type { DatabaseConnection } from '../../../api/src/database/connection.js';
import { vehicleMakes, vehicleModels, vehicleVariants } from '../../../api/src/database/vehicles-schema.js';
import { saveVariant } from '../../../api/src/vehicles/service.js';
import { referenceBodies, referenceTemplateBody, vehicleReferences } from '../features/vehicles/vehicle-reference-data.js';

const selection = z.strictObject({ referenceId: z.string().min(1).max(180), year: z.number().int() });

export function registerVehicleReference(db: DatabaseConnection['db'], router: Router) {
  router.post('/templates', (input, result) => {
    const parsed = selection.safeParse(input.body);
    const reference = parsed.success && vehicleReferences.find(({ id }) => id === parsed.data.referenceId);
    if (!parsed.success || !reference || parsed.data.year < reference.from || parsed.data.year > reference.through) {
      result.status(400).json({ error: 'Choose a reference vehicle and a year within its listed market years.' });
      return;
    }

    const { year } = parsed.data;
    const body = referenceTemplateBody(reference.body);
    const saved = db.transaction((tx) => {
      const make = tx.select({ id: vehicleMakes.id }).from(vehicleMakes)
        .where(sql`lower(${vehicleMakes.name}) = lower(${reference.make})`).get()
        ?? tx.insert(vehicleMakes).values({ name: reference.make }).returning({ id: vehicleMakes.id }).get();
      const model = tx.select({ id: vehicleModels.id }).from(vehicleModels).where(and(
        eq(vehicleModels.makeId, make.id), sql`lower(${vehicleModels.name}) = lower(${reference.model})`,
      )).get() ?? tx.insert(vehicleModels).values({ makeId: make.id, name: reference.model })
        .returning({ id: vehicleModels.id }).get();
      const existing = tx.select({ id: vehicleVariants.id }).from(vehicleVariants).where(and(
        eq(vehicleVariants.modelId, model.id), eq(vehicleVariants.yearFrom, year), eq(vehicleVariants.yearTo, year),
        eq(vehicleVariants.body, body), eq(vehicleVariants.name, ''), eq(vehicleVariants.generation, ''),
      )).get();
      if (existing) return { id: existing.id, created: false };

      const { id } = saveVariant(tx, {
        modelId: model.id, yearFrom: year, yearTo: year, body, name: '', generation: '', imageUrl: '',
        notes: body === reference.body ? '' : 'Philippine catalog body style · ' + referenceBodies[reference.body],
        windows: [],
      });
      return { id, created: true };
    }, { behavior: 'immediate' });

    result.status(saved.created ? 201 : 200).json(saved);
  });
}
