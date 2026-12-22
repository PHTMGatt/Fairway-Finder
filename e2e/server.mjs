// Runs the built app for the browser tests: production mode, throwaway in-memory MongoDB, fake
// secret, no provider keys. Nothing here can reach a real database.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { MongoMemoryServer } = createRequire(path.join(root, 'server/package.json'))('mongodb-memory-server');
const port = process.env.E2E_PORT ?? '4491';

const mongo = await MongoMemoryServer.create();
const server = spawn(process.execPath, ['server/dist/server.js'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'production',
    PORT: port,
    MONGODB_URI: `${mongo.getUri()}ff_e2e`,
    JWT_SECRET_KEY: 'browser-test-secret-not-real-0123456789',
    CLIENT_ORIGIN: `http://127.0.0.1:${port}`,
    // Empty, so a developer's own server/.env can't leak real keys into a test run.
    PLACES_API_KEY: '',
    GOLF_API_KEY: '',
    GMAIL_USER: '',
    GMAIL_APP_PASSWORD: '',
  },
});

const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', async (code) => {
  await mongo.stop();
  process.exit(code ?? 0);
});
