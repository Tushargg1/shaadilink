import { createApp } from '../dist/server/src/index.js';
import { getDb } from '../dist/server/src/db/client.js';
import { seedDatabase } from '../dist/server/src/db/seed.js';
import {
  isBlobSyncEnabled,
  pullDbFromBlobIfNewer,
  pushDbToBlob,
} from '../dist/server/src/db/blobSync.js';
import {
  isNeonSyncEnabled,
  pullDbFromNeonIfNewer,
  pushDbToNeon,
} from '../dist/server/src/db/neonSync.js';

let appInstance = null;
let dbInstance = null;

function buildApp() {
  dbInstance = getDb();
  seedDatabase(dbInstance);
  appInstance = createApp({ db: dbInstance });
  return appInstance;
}

async function getSyncedApp() {
  const replaced = isNeonSyncEnabled()
    ? await pullDbFromNeonIfNewer()
    : await pullDbFromBlobIfNewer();
  if (replaced || !appInstance || !dbInstance) {
    return buildApp();
  }
  return appInstance;
}

const STATELESS_AUTH_RE = /\/api\/(?:t\/[^/]+\/)?auth\/(?:platform\/login|couple\/login|guest\/login)$/;

export default async function handler(req, res) {
  const app = await getSyncedApp();
  const method = (req.method || 'GET').toUpperCase();
  const isMutation =
    method === 'POST' ||
    method === 'PATCH' ||
    method === 'PUT' ||
    method === 'DELETE';

  const reqPath = (req.url || '').split('?')[0];
  const needsBlobPush = !isNeonSyncEnabled() && isBlobSyncEnabled();
  if (needsBlobPush && isMutation && !STATELESS_AUTH_RE.test(reqPath)) {
    const origEnd = res.end.bind(res);
    let pushed = false;
    res.end = function wrappedEnd(...args) {
      if (!pushed && res.statusCode < 400 && dbInstance) {
        pushed = true;
        pushDbToBlob(dbInstance)
          .catch((err) => console.error('[handler] blob push failed:', err))
          .finally(() => origEnd(...args));
        return res;
      }
      return origEnd(...args);
    };
  }

  return app(req, res);
}
