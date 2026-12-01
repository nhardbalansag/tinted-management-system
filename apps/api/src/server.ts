import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { workspaceApplicationId } from './database/backups.js';
import { openDatabase } from './database/connection.js';

const config = loadConfig();
const development = process.argv.includes('--dev');
const webDirectory = development ? undefined : fileURLToPath(new URL('../../web/dist/', import.meta.url));
if (webDirectory && !existsSync(join(webDirectory, 'index.html'))) {
  throw new Error('The web build is missing. Run npm run build first.');
}
if (!existsSync(config.databasePath)) {
  throw new Error('The database is missing. Run npm run db:migrate first.');
}

const connection = openDatabase(config.databasePath);
if (connection.sqlite.pragma('application_id', { simple: true }) !== workspaceApplicationId ||
  !connection.sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'job_cut_plans'").get()) {
  connection.sqlite.close();
  throw new Error('The workspace database needs migration. Run npm run db:migrate first.');
}
const app = createApp({
  connection,
  origin: development ? config.devWebOrigin : config.publicOrigin,
  webDirectory,
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Tint Shop ${development ? 'API' : 'workspace'} listening at http://${config.host}:${config.port}`);
});

server.once('error', (error) => {
  connection.sqlite.close();
  console.error(error.message);
  process.exitCode = 1;
});

function shutdown() {
  server.close((error) => {
    connection.sqlite.close();
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
