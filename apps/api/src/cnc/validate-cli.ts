import { readFile } from 'node:fs/promises';
import { cutPlanExportSchema, vehiclePatternFileSchema } from '@tint/validation';

function describeCount(count: number, unit: string) {
  return count + ' ' + unit + (count === 1 ? '' : 's');
}

async function run(args: string[]) {
  if (args.length !== 1 || !args[0]) throw new Error('Use npm run cnc:validate -- <export.json>.');
  const input: unknown = JSON.parse(await readFile(args[0], 'utf8'));
  const pattern = typeof input === 'object' && input !== null && 'kind' in input && input.kind === 'tint-vehicle-pattern';
  const result = (pattern ? vehiclePatternFileSchema : cutPlanExportSchema).safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.join('.');
    throw new Error((path ? path + ' · ' : '') + (issue?.message ?? 'The export could not be validated.'));
  }

  const file = result.data;
  if (file.kind === 'tint-vehicle-pattern') {
    console.log('Valid vehicle pattern v1 · ' + describeCount(file.windows.length, 'window row') + ' · mm');
  } else {
    const count = file.sheets.reduce((total, sheet) => total + sheet.placements.length, 0);
    console.log('Valid cut plan v1 · ' + describeCount(file.sheets.length, 'sheet') + ' · ' + describeCount(count, 'piece') + ' · mm');
  }
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'The export could not be validated.');
  process.exitCode = 1;
}
