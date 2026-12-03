import { and, eq, sql } from 'drizzle-orm';
import type { Router } from 'express';
import { z } from 'zod';
import { windowPositions } from '@tint/shared-types';
import type { VehicleWindowInput } from '@tint/shared-types';
import type { DatabaseConnection } from '../../../api/src/database/connection.js';
import { vehicleMakes, vehicleModels, vehicleVariants, vehicleWindows } from '../../../api/src/database/vehicles-schema.js';
import { saveVariant } from '../../../api/src/vehicles/service.js';
import { publishedGlassForYear } from '../features/vehicles/published-glass.js';
import { referenceBodies, referenceTemplateBody, vehicleReferences } from '../features/vehicles/vehicle-reference-data.js';

const selection = z.strictObject({
  referenceId: z.string().min(1).max(180),
  year: z.number().int(),
  includePublished: z.boolean().default(false),
});

export function registerVehicleReference(db: DatabaseConnection['db'], router: Router) {
  router.post('/templates', (input, result) => {
    const parsed = selection.safeParse(input.body);
    const reference = parsed.success && vehicleReferences.find(({ id }) => id === parsed.data.referenceId);
    if (!parsed.success || !reference || parsed.data.year < reference.from || parsed.data.year > reference.through) {
      result.status(400).json({ error: 'Choose a reference vehicle and a year within its listed market years.' });
      return;
    }

    const { year, includePublished } = parsed.data;
    const published = includePublished ? publishedGlassForYear(reference.id, year) : undefined;
    const windows = published?.panes.map((pane): VehicleWindowInput => ({
      id: null,
      position: pane.position,
      name: (pane.name ?? windowPositions[pane.position]) + ' (published size)',
      widthMm: pane.widthMm,
      heightMm: pane.heightMm,
      quantity: 1,
      allowanceMm: 0,
      optional: true,
      filmId: null,
      vltBasisPoints: null,
    })) ?? [];
    const body = referenceTemplateBody(reference.body);
    const saved = db.transaction((tx) => {
      const make = tx.select({ id: vehicleMakes.id }).from(vehicleMakes)
        .where(sql`lower(${vehicleMakes.name}) = lower(${reference.make})`).get()
        ?? tx.insert(vehicleMakes).values({ name: reference.make }).returning({ id: vehicleMakes.id }).get();
      const model = tx.select({ id: vehicleModels.id }).from(vehicleModels).where(and(
        eq(vehicleModels.makeId, make.id), sql`lower(${vehicleModels.name}) = lower(${reference.model})`,
      )).get() ?? tx.insert(vehicleModels).values({ makeId: make.id, name: reference.model })
        .returning({ id: vehicleModels.id }).get();
      const existing = tx.select().from(vehicleVariants).where(and(
        eq(vehicleVariants.modelId, model.id), eq(vehicleVariants.yearFrom, year), eq(vehicleVariants.yearTo, year),
        eq(vehicleVariants.body, body), eq(vehicleVariants.name, ''), eq(vehicleVariants.generation, ''),
      )).get();
      if (existing && (!windows.length || tx.select({ id: vehicleWindows.id }).from(vehicleWindows)
        .where(eq(vehicleWindows.variantId, existing.id)).limit(1).get())) {
        return { id: existing.id, created: false, addedPublished: false };
      }

      const initialNotes = existing?.notes ?? (body === reference.body ? ''
        : 'Philippine catalog body style · ' + referenceBodies[reference.body]);
      const publishedNotes = published ? [
        'Published replacement glass · ' + published.fitment + '. Check the vehicle’s glass before quoting or cutting.',
        ...published.panes.map((pane) => pane.part + ' · ' + pane.source.url),
      ].join('\n') : '';
      const combinedNotes = [initialNotes, publishedNotes].filter(Boolean).join('\n\n');
      const { id } = saveVariant(tx, {
        modelId: model.id, yearFrom: year, yearTo: year, body, name: '', generation: '', imageUrl: existing?.imageUrl ?? '',
        notes: combinedNotes.length <= 1500 ? combinedNotes : initialNotes, windows,
      }, existing);
      return { id, created: existing === undefined, addedPublished: windows.length > 0 };
    }, { behavior: 'immediate' });

    result.status(saved.created ? 201 : 200).json(saved);
  });
}
