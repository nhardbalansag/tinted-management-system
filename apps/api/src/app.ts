import { basename, dirname, join } from 'node:path';
import express from 'express';
import type { CookieOptions, ErrorRequestHandler, Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { HealthStatus } from '@tint/shared-types';
import { signInSchema } from '@tint/validation';
import { AuthenticationBusy, getSessionOwner, SESSION_DURATION_MS, signInOwner, signOutOwner } from './auth.js';
import { createCalculatorRouter } from './calculator/routes.js';
import { createCustomersRouter } from './customers/routes.js';
import type { DatabaseConnection } from './database/connection.js';
import { settings } from './database/schema.js';
import { createFinanceRouter } from './finance/routes.js';
import { createInventoryRouter } from './inventory/routes.js';
import { createJobsRouter } from './jobs/routes.js';
import { createMaterialsRouter } from './materials/routes.js';
import { renderQuotationPdf } from './quotations/pdf-node.js';
import { createQuotationsRouter } from './quotations/routes.js';
import { createServicesRouter } from './services/routes.js';
import { createVehiclesRouter } from './vehicles/routes.js';
import { createWorkspaceRouter } from './workspace/routes.js';

interface AppOptions {
  connection: DatabaseConnection;
  origin: string;
  webDirectory?: string;
}

function readSessionCookie(req: Request, name: string) {
  const prefix = name + '=';
  const cookie = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

export function createApp({ connection, origin, webDirectory }: AppOptions) {
  const { db } = connection;
  const app = express();
  const api = express.Router();
  const secure = new URL(origin).protocol === 'https:';
  const cookieName = secure ? '__Host-tint_session' : 'tint_session';
  const cookieOptions: CookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/' };
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
  });

  app.set('env', webDirectory ? 'production' : 'development');
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: secure ? [] : null } },
    strictTransportSecurity: secure ? undefined : false,
    referrerPolicy: { policy: 'same-origin' },
  }));

  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('origin') !== origin) {
      res.status(403).json({ error: 'Request origin is not allowed.' });
      return;
    }
    next();
  });
  api.use('/calculator', requireOwner, express.json({ limit: '32kb' }), createCalculatorRouter(db, express.Router()));
  api.use('/services', requireOwner, express.json({ limit: '32kb' }), createServicesRouter(db, express.Router()));
  api.use('/vehicles', requireOwner, express.json({ limit: '40kb' }), createVehiclesRouter(db, express.Router()));
  api.use('/customers', requireOwner, express.json({ limit: '16kb' }), createCustomersRouter(db, express.Router()));
  api.use('/quotations', requireOwner, express.json({ limit: '48kb' }), createQuotationsRouter(db, express.Router(), renderQuotationPdf));
  api.use('/job-orders', requireOwner, express.json({ limit: '96kb' }), createJobsRouter(db, express.Router()));
  api.use('/finances', requireOwner, express.json({ limit: '16kb' }), createFinanceRouter(db, express.Router()));
  api.use('/workspace', requireOwner, express.json({ limit: '16kb' }), createWorkspaceRouter(connection, ownerFor));
  api.use('/materials', requireOwner, express.json({ limit: '16kb' }), createMaterialsRouter(db, express.Router()));
  api.use('/inventory', requireOwner, express.json({ limit: '16kb' }), createInventoryRouter(db, express.Router()));
  api.use(express.json({ limit: '16kb' }));

  api.get('/health', (_req, res) => {
    let result: HealthStatus;
    try {
      const defaults = db.select({ id: settings.id }).from(settings).get();
      if (!defaults) throw new Error('Missing workspace defaults.');
      result = { status: 'ok', database: 'ready' };
    } catch {
      result = { status: 'unavailable', database: 'unavailable' };
    }
    res.status(result.status === 'ok' ? 200 : 503).json(result);
  });

  api.post('/auth/login', loginLimiter, async (req, res) => {
    const input = signInSchema.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ error: 'Enter a valid email and password.' });
      return;
    }

    const { email, password } = input.data;
    const signedIn = await signInOwner(db, email, password, readSessionCookie(req, cookieName));
    if (!signedIn) {
      res.status(401).json({ error: 'Email or password is incorrect.' });
      return;
    }

    res.cookie(cookieName, signedIn.token, { ...cookieOptions, maxAge: SESSION_DURATION_MS });
    res.json(signedIn.owner);
  });

  api.post('/auth/logout', (req, res) => {
    signOutOwner(db, readSessionCookie(req, cookieName));
    res.clearCookie(cookieName, cookieOptions);
    res.sendStatus(204);
  });

  function ownerFor(req: Request) {
    return getSessionOwner(db, readSessionCookie(req, cookieName));
  }

  function requireOwner(req: Request, res: express.Response, next: express.NextFunction) {
    const owner = ownerFor(req);
    if (!owner) {
      res.status(401).json({ error: 'Sign in to continue.' });
      return;
    }

    res.locals.owner = owner;
    next();
  }

  api.get('/auth/session', requireOwner, (_req, res) => {
    res.json(res.locals.owner);
  });
  api.use((_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });
  app.use('/api', api);

  if (webDirectory) {
    const assets = join(webDirectory, 'assets');
    app.use(express.static(webDirectory, {
      index: false,
      redirect: false,
      setHeaders(response, file) {
        const fingerprinted = dirname(file) === assets && /-[\w-]{8}\.[a-z0-9]+$/i.test(basename(file));
        response.setHeader('Cache-Control', fingerprinted ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    }));
    app.get('/{*path}', (req, res, next) => {
      if (!req.accepts('html') || req.path.startsWith('/assets/') || req.path.split('/').at(-1)?.includes('.')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(join(webDirectory, 'index.html'));
    });
  }

  const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof AuthenticationBusy) {
      res.setHeader('Retry-After', '1');
      res.status(429).json({ error: 'Authentication is busy. Try again shortly.' });
      return;
    }
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'The request body is not valid JSON.' });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'The request body is too large.' });
      return;
    }
    console.error('Request failed.', error instanceof Error ? error.name : 'Unknown error');
    res.status(500).json({ error: 'The server could not complete the request.' });
  };
  app.use(handleError);
  return app;
}
