import { mkdtempDisposable } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { OwnerIdentity } from '@tint/shared-types';
import { auditQuerySchema, backupInputSchema } from '@tint/validation';
import { appendAudit, listAudit } from '../audit.js';
import { confirmOwnerPassword } from '../auth.js';
import { backupFilename, prepareSnapshot } from '../database/backups.js';
import type { DatabaseConnection } from '../database/connection.js';
import { settings } from '../database/schema.js';

function sendBackup(response: Response, path: string) {
  response.type('application/vnd.sqlite3');
  return new Promise<void>((resolve, reject) => {
    response.download(path, backupFilename(), { acceptRanges: false, cacheControl: false, lastModified: false }, (error) => {
      if (error && !response.destroyed) reject(error);
      else resolve();
    });
  });
}

export function createWorkspaceRouter({ db, sqlite }: DatabaseConnection, ownerFor: (req: Request) => OwnerIdentity | undefined) {
  const router = Router();
  const backupLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many backup attempts. Try again in 15 minutes.' },
  });
  let exporting = false;

  router.get('/settings', (_req, res) => {
    const workspace = db.select({ currency: settings.currency, timezone: settings.timezone })
      .from(settings).get();
    if (!workspace) {
      res.status(503).json({ error: 'Workspace settings are unavailable.' });
      return;
    }
    res.json(workspace);
  });

  router.get('/audit', (req, res) => {
    const query = auditQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: 'Choose a valid audit history filter.' });
      return;
    }
    res.json(listAudit(db, query.data));
  });

  router.post('/backup', backupLimiter, async (req, res) => {
    const input = backupInputSchema.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: 'Enter your owner password to prepare a backup.' });
      return;
    }
    if (exporting) {
      res.status(409).json({ error: 'A database backup is already in progress.' });
      return;
    }
    exporting = true;
    try {
      if (!(await confirmOwnerPassword(db, input.data.password))) {
        res.status(403).json({ error: 'The owner password is incorrect.' });
        return;
      }
      if (res.destroyed) return;
      if (!ownerFor(req)) {
        res.status(401).json({ error: 'Sign in to continue.' });
        return;
      }
      const scratch = await mkdtempDisposable(join(tmpdir(), 'tint-backup-'));
      try {
        const path = join(scratch.path, 'snapshot.sqlite');
        await prepareSnapshot(sqlite, path);
        if (res.destroyed) return;
        const owner = ownerFor(req);
        if (!owner) {
          res.status(401).json({ error: 'Sign in to continue.' });
          return;
        }
        appendAudit(db, { actor: 'owner', action: 'backupCreated', entity: 'backup' });
        await sendBackup(res, path);
      } finally {
        await scratch.remove();
      }
    } finally {
      exporting = false;
    }
  });

  return router;
}
