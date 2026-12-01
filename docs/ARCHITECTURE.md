# Architecture

The repository uses npm workspaces. The React workspace in `apps/web` uses Vite, Tailwind, React Router, TanStack Query and Lucide. Shared packages define business contracts, Zod validation and deterministic calculations.

The React app runs workspace commands in the browser. Those commands reuse the existing business services and SQLite migrations. SQLite runs through sql.js and its WebAssembly engine. Vercel hosts the static files. [sql.js documentation](https://sql.js.org/)

The browser saves SQLite snapshots to IndexedDB. Each write compares the version it read with the currently stored version in the same IndexedDB transaction. If another action saved first, the later action reports a conflict and keeps the first snapshot. Records belong to the browser profile and site address.

Business mutations append audit history in the same SQLite transaction. Settings exports a portable SQLite file. Restore checks the application marker, migration history, database integrity and foreign keys before replacing the browser copy. Legacy imports preserve business records and clear old account credentials and sessions. The legacy server and command-line tools remain available for exporting older databases and exercising the original business tests.

The owner workspace generates the same per-service rectangular film layout for stock reservations and CNC export. Versioned JSON and dimensioned SVG files provide the offline handoff. A standalone CLI validates the JSON. [AutoTint handoff contract](AUTOTINT_HANDOFF.md)

Builds compile the workspaces before bundling the web app. Route modules load on demand, and the PDF renderer and fonts load when a quotation is exported. Customer documents and equipment handoff files are generated in the browser.
