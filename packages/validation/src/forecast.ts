import { z } from 'zod';
import { forecastLimits } from '@tint/shared-types';
import type { ForecastInput } from '@tint/shared-types';

const amount = z.number().int().min(0).max(forecastLimits.amountCentavos);

export const forecastInputSchema = z.strictObject({
  fixedExpensesCentavos: amount,
  sellingPriceCentavos: amount,
  variableCostCentavos: amount,
  targetProfitCentavos: amount,
  vehicles: z.number().int().min(0).max(forecastLimits.firstMonthVehicles),
  growthBasisPoints: z.number().int().min(forecastLimits.minimumGrowthBasisPoints).max(forecastLimits.maximumGrowthBasisPoints),
}) satisfies z.ZodType<ForecastInput>;
