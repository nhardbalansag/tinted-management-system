import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { verifyWorkspaceSchema } from './database/backups.js';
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
try {
  verifyWorkspaceSchema(connection.sqlite);
} catch {
  connection.sqlite.close();
  throw new Error('The workspace database does not match this release. Check DATABASE_PATH and run npm run db:migrate for pending migrations.');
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

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => server.closeAllConnections(), 15_000).unref();
  server.close((error) => {
    clearTimeout(deadline);
    connection.sqlite.close();
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
