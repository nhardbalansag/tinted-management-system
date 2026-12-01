import type { VehicleVariant } from '@tint/shared-types';
import { vehiclePatternFileSchema } from '@tint/validation';
import { VehicleError } from './service.js';

export function vehiclePatternFile(variant: VehicleVariant, expectedRevision: number) {
  if (variant.revision !== expectedRevision) throw new VehicleError(409, 'The template changed. Reopen it before downloading.');
  if (!variant.windows.length) throw new VehicleError(409, 'Add window measurements before exporting a vehicle pattern.');
  return vehiclePatternFileSchema.parse({
    kind: 'tint-vehicle-pattern', schemaVersion: 1, units: 'mm', geometry: 'rectangular-blank',
    rotationPolicy: 'service-defined',
    template: {
      id: variant.id, revision: variant.revision, make: variant.makeName, model: variant.modelName, name: variant.name,
      generation: variant.generation, body: variant.body, yearFrom: variant.yearFrom, yearTo: variant.yearTo,
    },
    windows: variant.windows.map(({ id, name, position, widthMm, heightMm, allowanceMm, quantity, optional, filmId, vltBasisPoints }) => ({
      id, name, position, glassWidthMm: widthMm, glassHeightMm: heightMm, allowanceMm, quantity, optional,
      recommendedFilmId: filmId, vltBasisPoints,
    })),
  });
}
