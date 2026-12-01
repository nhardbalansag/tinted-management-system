import { access, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const workspaces = ['apps/api', 'apps/web', 'packages/shared-types', 'packages/validation', 'packages/calculation-engine'];
const releaseFiles = [
  ...workspaces.flatMap((workspace) => [workspace + '/package.json', workspace + '/dist']),
  'apps/api/drizzle', 'package-lock.json', '.env.example', '.nvmrc',
  'docs/DEPLOYMENT.md', 'docs/AUTOTINT_HANDOFF.md',
];

async function stage([directory, ...extra]) {
  if (!directory || extra.length) throw new Error('Use npm run release:stage -- <new-release-folder>.');
  const destination = resolve(directory);
  await Promise.all(releaseFiles.map((file) => access(join(root, file))));
  const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const run = (name) => 'node --env-file-if-exists=.env apps/api/dist/' + name + '.js';
  manifest.scripts = {
    start: run('server'),
    'db:migrate': run('database/migrate'),
    'owner:create': run('owner-cli'),
    'owner:reset-password': run('owner-cli') + ' --reset-password',
    'db:backup': run('database/recovery-cli') + ' backup',
    'db:restore': run('database/recovery-cli') + ' restore',
    'cnc:validate': run('cnc/validate-cli'),
  };

  await mkdir(destination);
  for (const file of releaseFiles) {
    const target = join(destination, file);
    await mkdir(dirname(target), { recursive: true });
    await cp(join(root, file), target, { recursive: true, force: false, errorOnExist: true });
  }
  await writeFile(join(destination, 'package.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  console.log('Production release staged at ' + destination);
}

try {
  await stage(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Release staging failed.');
  process.exitCode = 1;
}
