// Runs the built app for the browser tests: production mode, throwaway in-memory MongoDB, fake
// secret, no provider keys. Nothing here can reach a real database.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromServer = createRequire(path.join(root, 'server/package.json'));
const { MongoMemoryServer } = fromServer('mongodb-memory-server');
const port = process.env.E2E_PORT ?? '4491';

const mongo = await MongoMemoryServer.create();
const uri = `${mongo.getUri()}ff_e2e`;

// One fresh account per screen size and try, for account.spec.mjs.
const { default: mongoose } = await import(pathToFileURL(fromServer.resolve('mongoose')).href);
const { default: Profile } = await import(pathToFileURL(path.join(root, 'server/dist/models/Profile.js')).href);
await mongoose.connect(uri);
for (const size of ['phone', 'desktop', 'iphone']) {
  for (const attempt of [0, 1]) {
    await Profile.create({ name: `${size} ${attempt}`, email: `${size}-${attempt}@example.com`, password: 'browser-pass-1' });
  }
}
await mongoose.disconnect();

const server = spawn(process.execPath, ['server/dist/server.js'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: 'production',
    PORT: port,
    MONGODB_URI: uri,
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
