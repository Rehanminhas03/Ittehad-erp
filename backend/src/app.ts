import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './http/errorHandler';
import { buildOpenApiDocument } from './http/openapi';
import { logger } from './lib/logger';
import { emitDataChanged } from './lib/realtime';
import { metaRouter } from './modules/integrations/meta';
import { servedRouters } from './modules';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use(helmet());
  app.use(cors({ origin: 'https://ittehad-crm-production.up.railway.app', credentials: true }));
  // The raw body is kept for the signature of the Meta webhook calls.
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());
  app.use((req, res, next) => {
    req.requestId = req.get('x-request-id') ?? randomUUID();
    res.setHeader('x-request-id', req.requestId);
    next();
  });
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger, genReqId: (req) => (req as express.Request).requestId ?? randomUUID(), autoLogging: { ignore: (req) => req.url === '/api/health' } }));
  }

  // Meta webhook (public, HTTPS on Railway): /api/meta/webhook, also served at /api/integrations/meta/webhook.
  app.use('/api/meta', metaRouter);
  app.use('/api/integrations/meta', metaRouter);
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  const openapi = buildOpenApiDocument();
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openapi);
  });

  // A change saved (any write that succeeded): tell every open browser to refresh its screen.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS' && req.path.startsWith('/api/') && !req.path.startsWith('/api/auth/')) {
      res.on('finish', () => {
        if (res.statusCode < 400) emitDataChanged(req.path.split('/')[2] ?? '', (req as { access?: { userId?: number } }).access?.userId ?? null);
      });
    }
    next();
  });

  // The OpenAPI document above still describes every module (the frontend client is generated from it).
  for (const r of servedRouters) app.use(r.mountPath, r.router);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
