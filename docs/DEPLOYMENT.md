# Deploy and operate Tint Shop Management

The verified deployment is one Node.js process and one local SQLite database on a Windows shop PC. The built server delivers the web app and API at the same address. Install Node.js 24.4 or later in the 24.x series and use the npm version supplied with it.

## Publish the frontend on Vercel

Keep the Vercel project root at the repository root and use `npm run build`. The root `vercel.json` sets the output directory to `apps/web/dist`, where Vite writes the frontend. This deployment serves static files. Sign-in and shop operations require the Express API and persistent storage. [Vercel output directory configuration](https://vercel.com/docs/project-configuration/vercel-json#outputdirectory)

## Stage a release

From a clean checkout of the intended commit, build the app and stage it to a new folder. Keep release folders and the live database in separate locations. The parent of the release folder must exist.

```powershell
$releaseParent = Join-Path $env:LOCALAPPDATA 'Tint Shop Releases'
New-Item -ItemType Directory -Path $releaseParent -Force
$releaseFolder = Join-Path $releaseParent 'release-01'

npm ci
npm run build
npm run release:stage -- $releaseFolder
```

The staged folder contains the built web app, server and operator commands, migrations and the dependency lockfile. Move that folder to the shop PC if you built it elsewhere. From the staged folder, install production dependencies using its lockfile. [npm clean-install documentation](https://docs.npmjs.com/cli/v11/commands/npm-ci/)

```powershell
Set-Location -LiteralPath $releaseFolder
npm ci --omit=dev
```

## Set up the shop

In the staged folder, create `.env` using `.env.example` as a template. Set `DATABASE_PATH` to the live SQLite file on a local volume outside the release folder and cloud synchronization. A Windows path such as `C:/ShopData/TintShop/tint.sqlite` is accepted. Limit access to that folder and backups to the shop operator account. The default local URL is `http://127.0.0.1:3001`. If you change the port, set `PORT` and `PUBLIC_ORIGIN` together.

```powershell
npm run db:migrate
npm run owner:create
npm start
```

Run the interactive owner setup once for a new database. Keep the process running while the shop is open. Verify that `/api/health` returns HTTP 200 and reports the database ready, then open the workspace and sign in.

For network access, use the shop's approved HTTPS reverse proxy, keep the application bound to loopback, and set `PUBLIC_ORIGIN` to the exact HTTPS browser origin. Keep private API responses and backups out of proxy caches. Confirm the host, proxy and access rules in that environment before rollout.

## Upgrade and recover

1. Stop the current instance with Ctrl+C or your service supervisor. From the current release, run `npm run db:backup -- "C:/ShopBackups/pre-upgrade.sqlite"` using a new backup path. Keep the old release and its configuration.
2. Stage the new release in a different folder and install its dependencies. Point its `.env` to the existing database and run `npm run db:migrate` before starting it.
3. Check health, owner sign-in, inventory and financial reports. Startup checks that the database migration history matches the release.

For a recovery drill, use `npm run db:restore -- "C:/ShopBackups/pre-upgrade.sqlite" "C:/ShopData/TintShop/recovered.sqlite"`. Use a new destination on a local filesystem with hard-link support. Verify sign-in and balances on the recovered file with a separate port and matching origin. When ready to switch, stop the regular instance and point its `DATABASE_PATH` to the verified file. A rollback across a schema upgrade uses the previous release with a restored copy of its pre-upgrade backup.

Backups contain shop records and the owner password hash. Save a copy in private, encrypted storage and test recovery periodically. Start with a fresh sign-in after a restore. If you need to reset the owner's password, point `DATABASE_PATH` at the intended database and run `npm run owner:reset-password` locally.

## Verify a release before rollout

From the source checkout, run the following command against an installed staged release.

```powershell
npm run release:verify -- $releaseFolder
```

The verifier uses a disposable database and loopback processes. It exercises migration replay, the cached web bundle, sign-in, a stock purchase and supplier payment, quotations and a customer PDF, installation with cut-plan validation, deposits and payments, inventory and report reconciliation, and backup and restore. The default run creates 200 completed jobs and measures 120 mixed reads with four concurrent clients. It reports median and 95th-percentile latency for the machine running the check.
