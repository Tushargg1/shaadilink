import { createApp } from '../dist/server/src/index.js';
import { getDb } from '../dist/server/src/db/client.js';
import { seedDatabase } from '../dist/server/src/db/seed.js';

let appInstance = null;

function getApp() {
  if (!appInstance) {
    const db = getDb();
    seedDatabase(db);
    appInstance = createApp({ db });
  }
  return appInstance;
}

export default function handler(req, res) {
  const app = getApp();
  return app(req, res);
}
