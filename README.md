# Tint Shop Management System

TM0 establishes a local, single-shop owner workspace. It includes sign-in, the dashboard and settings shell, and SQLite-backed sessions and business defaults.

## First run

Install Node.js 24.4 or later in the 24.x series and npm. From the checkout root, run the following commands. The owner setup prompts for an email and a password of 12–128 characters and asks for confirmation. Run it in an interactive terminal.

```sh
npm ci
npm run db:migrate
npm run owner:create
npm run dev
```

Open [the development workspace](http://127.0.0.1:5173) and sign in with the credentials you created. The Express API listens on port 3001. Its [health endpoint](http://127.0.0.1:3001/api/health) returns HTTP 200 when SQLite and the workspace defaults are available.

## Local configuration

Default configuration requires no environment file. For overrides, copy `.env.example` to `.env` at the root before starting the commands.

| Variable | Default | Purpose |
| --- | --- | --- |
| HOST | 127.0.0.1 | Express listen address |
| PORT | 3001 | Express listen port and Vite proxy target |
| DEV_WEB_ORIGIN | http://127.0.0.1:5173 | Canonical browser origin and listen address in Vite development |
| PUBLIC_ORIGIN | http://127.0.0.1:3001 | Canonical browser origin for the built app. An HTTPS origin enables Secure cookies. Update it if you copy the example and change PORT. |
| DATABASE_PATH | OS local data directory, under Tint Shop/tint.sqlite | Absolute path or path relative to the checkout root. The default uses LOCALAPPDATA on Windows and XDG_DATA_HOME or ~/.local/share on other platforms. |

Use the configured browser origin exactly, since the API checks it for sign-in and sign-out. Keep the database in a local directory outside cloud synchronization. Migration files are committed and safe to reapply in sequence. When you change the schema, run `npm run db:generate`, review the generated migration and run `npm run db:migrate`.

## Verify and run the built app

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

Stop the development servers before running `npm start` on the same port. The [built workspace](http://127.0.0.1:3001) uses the same SQLite configuration and serves the browser app and API from Express.

See [the development plan](DEVELOPMENT_PLAN.md), [verification results](PROGRESS.md) and the [architecture](docs/ARCHITECTURE.md).
