// server/src/server.ts
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import dotenv from 'dotenv';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express4';
import { getMissingCoreEnvironment, getProviderCapabilities, getWeakEnvironment } from './utils/runtimeEnvironment.js';

dotenv.config({
  path: path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../.env'
  ),
});

const {
  PORT = '3001',
  NODE_ENV = 'development',
  TRUST_PROXY,
  DEBUG_CLIENT_IP,
  CLIENT_ORIGIN,
} = process.env;

const missingCoreEnvironment = getMissingCoreEnvironment(process.env);
if (missingCoreEnvironment.length) {
  console.error(
    `❌ Missing required environment variables: ${missingCoreEnvironment.join(', ')}`
  );
  process.exit(1);
}

// A short signing secret makes logins guessable, and an unencrypted database link can be read on the
// way. Refuse to start: the host keeps the version that was already running.
const weakEnvironment = NODE_ENV === 'production' ? getWeakEnvironment(process.env) : [];
if (weakEnvironment.length) {
  console.error(`❌ Unsafe production settings: ${weakEnvironment.join('; ')}`);
  process.exit(1);
}

const providerCapabilities = getProviderCapabilities(process.env);

if (NODE_ENV !== 'production') {
  console.log(`🔑 Environment loaded:
  • MongoDB URI: configured
  • Server Port: ${PORT}
  • Places Provider: ${providerCapabilities.google ? 'configured' : 'fallback-only'}
  • Golf Provider: ${providerCapabilities.golf ? 'configured' : 'unavailable'}
  • JWT Secret: configured`);
}

import mongoose from 'mongoose';
import { connectDatabase } from './config/connection.js';
import { initializeModelIndexes } from './models/index.js';
import { schema } from './schemas/index.js';
import courseRoutes from './routes/courseRoutes.js';
import weatherRoutes from './routes/weatherRoutes.js';
import mapRoutes from './routes/mapRoutes.js';
import golfRoutes from './routes/golfRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import { authenticateToken } from './utils/auth.js';
import {
  apiLimiter,
  golfLimiter,
  graphqlLimiter,
  mapLimiter,
  placesLimiter,
  rateLimitMiddleware,
  resolveTrustProxy,
} from './utils/rateLimit.js';
import { securityHeaders } from './utils/securityHeaders.js';
import { startGuestCleanup } from './utils/guestCleanup.js';
import { formatError } from './utils/formatError.js';
import { sessionCookie } from './utils/session.js';
import { plainQuery } from './utils/plainQuery.js';
import { queryLimits } from './utils/queryLimits.js';
import { createShutdown } from './utils/shutdown.js';
import { serveClient } from './utils/staticFiles.js';

async function startServer() {
  try {
    await connectDatabase();
    await initializeModelIndexes();
    console.log('✅ MongoDB indexes ready (guest TTL + invite uniqueness)');
    startGuestCleanup();

    const apollo = new ApolloServer({
      typeDefs: schema.typeDefs,
      resolvers: schema.resolvers,
      validationRules: [queryLimits()],
      formatError,
      introspection: NODE_ENV !== 'production',
      includeStacktraceInErrorResponses: false,
    });
    await apollo.start();

    const app = express();
    app.set('trust proxy', resolveTrustProxy(TRUST_PROXY, NODE_ENV));
    const corsOrigin = CLIENT_ORIGIN || (NODE_ENV === 'production' ? false : 'http://localhost:3000');
    app.disable('x-powered-by');
    app.use(securityHeaders(NODE_ENV === 'production'));
    app.use(cors({ origin: corsOrigin, credentials: true }));
    app.use(express.json({ limit: '100kb' }));
    app.use(compression());

    // Note; Opt-in check that req.ip is the real client IP behind Render's proxy
    if (DEBUG_CLIENT_IP === 'true') {
      app.get('/api/debug/client-ip', (req, res: Response) => {
        const forwarded = String(req.headers['x-forwarded-for'] || '');
        res.json({
          ip: req.ip,
          trustProxy: app.get('trust proxy'),
          forwardedHops: forwarded ? forwarded.split(',').length : 0,
        });
      });
    }

    // Trips, and places in search addresses, are never kept by a browser or a proxy on the way.
    app.use(['/graphql', '/api'], (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
    app.use('/api', rateLimitMiddleware(apiLimiter));
    app.use('/api', plainQuery);
    app.use('/api/golf', rateLimitMiddleware(golfLimiter));
    app.use('/api/courses', rateLimitMiddleware(placesLimiter));
    app.use('/api/map', rateLimitMiddleware(mapLimiter));
    app.use('/api', courseRoutes);
    app.use('/api', weatherRoutes);
    app.use('/api', mapRoutes);
    app.use('/api', golfRoutes);
    app.use('/api', locationRoutes);
    // Unknown API paths are a JSON 404, never the app's HTML page.
    app.use('/api', (_req, res: Response) => res.status(404).json({ error: 'Not found' }));

    app.get('/health', (_req, res: Response) => res.status(200).json({ status: 'ok' }));

    app.use('/graphql', rateLimitMiddleware(graphqlLimiter));
    app.use(
      '/graphql',
      expressMiddleware(apollo, {
        context: async ({ req, res }) => {
          const r = req as any;
          authenticateToken({ req: r, res });
          return { user: r.user, ip: r.ip, session: sessionCookie(r, res as any) };
        },
      })
    );

    if (NODE_ENV === 'production') {
      const staticPath = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../../client/dist'
      );
      serveClient(app, staticPath);
    }

    const portNumber = parseInt(PORT, 10) || 3001;
    const server = app.listen(portNumber, () => {
      console.log(`🚀 Server running on port ${portNumber}`);
    });

    const shutdown = createShutdown(server, { closeDatabase: () => mongoose.disconnect() });
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (err) {
    console.error('❌ Server startup failed:', err);
    process.exit(1);
  }
}

startServer();
