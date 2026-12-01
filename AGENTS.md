# Tint Shop Management System

Work within the phase the owner has authorized. Review DEVELOPMENT_PLAN.md, PROGRESS.md and the applicable docs before editing. Update PROGRESS.md with observed verification results and stop at the phase boundary for owner review. Advancing to the next phase requires explicit owner approval.

- Use strict TypeScript and npm workspaces. Keep the React app, browser workspace services and shared packages modular. Validate external input with Zod. The workspace services are authoritative for records and calculations saved to SQLite. Keep the legacy server compatible with recoverable backups and regression checks.
- Use integer centavos, normalized measurement units, explicit rounding, PHP and Asia/Manila as described in docs/BUSINESS_RULES.md.
- Generate and commit Drizzle migrations for schema changes. Enable foreign keys, use transactions for related writes and cover persistence and upgrade behavior when relevant.
- Preserve issued quotations and finalized job costs. Use reversals for finalized financial and stock records. Enforce stock safety in the transaction that writes the movement.
- Use semantic HTML, keyboard-accessible controls and responsive layouts. Keep internal quotation data out of customer documents. Identify development fixtures wherever they are visible.
- Keep runtime databases, credentials, customer information and backups out of Git. Use synthetic fixtures in tests.
- Run npm run lint, npm run typecheck, npm test and npm run build at each phase exit. Record changes, commands, acceptance evidence and unresolved issues.
- After each completed, verified development phase, commit the phase changes, push to the GitHub repository, and confirm the remote contains the commit before handing off. Phase approval still governs when the next phase can begin.
