# Architecture

The repository uses npm workspaces. apps/web contains the React workspace for shop operations, using Vite, Tailwind, React Router, TanStack Query and Lucide. apps/api contains the Express REST API, auth service, SQLite connection and migrations. packages/shared-types defines API contracts, packages/validation defines boundary schemas and packages/calculation-engine holds pure, deterministic business primitives.

The browser calls relative /api URLs. Vite proxies the API in development. The built Express server serves the frontend and API from one origin. Environment records and filesystem paths are server-side. Only the API opens SQLite or writes business data.

Owner setup runs from a local CLI and stores a salted scrypt password hash. Sign-in issues an opaque, expiring cookie backed by a revocable SQLite session. The server checks the browser origin on API mutations and limits sign-in attempts. An HTTPS public origin enables the Secure flag for sessions. TM12 verifies the owner boundary for each private route and bounds concurrent password verification. The local recovery command rotates the owner password and revokes all sessions together.

Business mutations append audit history in the same SQLite transaction. Audit responses use fixed record metadata. The Settings backup endpoint requires an owner session and password confirmation. It holds one export at a time and rechecks the session before sending a private attachment.

Backups use the SQLite Online Backup API. Recovery checks the application marker, migration history, database integrity and foreign keys before publishing to a new path. [SQLite backup documentation](https://www.sqlite.org/backup.html)

The owner workspace generates the same per-service rectangular film layout for stock reservations and CNC export. Versioned JSON and dimensioned SVG files provide the offline handoff. A standalone CLI validates the JSON. [AutoTint handoff contract](AUTOTINT_HANDOFF.md)

Builds compile the workspaces before bundling the web app. The release uses compiled operator commands and a lockfile-based runtime install. Fingerprinted web assets are cached for one year, HTML is revalidated and API responses use no-store. Route modules load on demand inside the workspace shell. Business calculations remain framework-independent for unit testing and reuse, with server-side calculations authoritative when records are saved. [Express static middleware](https://expressjs.com/en/resources/middleware/serve-static/)
