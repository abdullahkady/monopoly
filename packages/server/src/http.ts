import { join, sep } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import type { RoomSummary } from '@monopoly/protocol';
import { isCorsOriginAllowed, type Config } from './config.js';
import type { Logger } from './log.js';

/** REST API, static web app and SPA fallback. */
export function createHttpApp(config: Config, listPublicRooms: () => RoomSummary[], log: Logger): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    const origin = req.headers.origin;
    if (origin && req.path.startsWith('/api/') && isCorsOriginAllowed(config, origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json(listPublicRooms());
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Not found' });
  });

  const webDist = config.webDist;
  if (webDist) {
    const indexHtml = join(webDist, 'index.html');
    app.use(
      express.static(webDist, {
        index: false,
        setHeaders: (res, path) => {
          const hashed = path.includes(`${sep}assets${sep}`);
          res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('text').send('Monopoly server is running. The web app is not built: run `npm run build` (or use the Vite dev server).');
    });
  }

  app.use((_req, res) => {
    res.status(404).type('text').send('Not found');
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    log.error('http error', { err });
    if (!res.headersSent) res.status(500).type('text').send('Internal server error');
  };
  app.use(onError);

  return app;
}
