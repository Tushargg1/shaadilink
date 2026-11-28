import path from 'node:path';

export interface AppConfig {
  PORT: number;
  APP_BASE_DOMAIN: string;
  TRUST_PROXY: boolean;
  COOKIE_SECURE: boolean;
  DATA_DIR: string;
  DB_PATH: string;
  UPLOAD_DIR: string;
  SESSION_SECRET: string;
  SESSION_TTL_HOURS: number;
  NODE_ENV: string;
}

export function getConfig(): AppConfig {
  const isVercel = Boolean(process.env.VERCEL);
  const dataDir = path.resolve(
    process.env.DATA_DIR ||
      (isVercel
        ? path.join('/tmp', 'shaadi-data')
        : path.join(process.cwd(), 'data')),
  );
  const dbPath = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : (isVercel
        ? path.join('/tmp', 'shaadi.db')
        : path.join(dataDir, 'shaadi.db'));
  const uploadDir = process.env.UPLOAD_DIR
    ? path.resolve(process.env.UPLOAD_DIR)
    : (isVercel
        ? path.join('/tmp', 'shaadi-uploads')
        : path.join(dataDir, 'uploads'));

  return {
    PORT: Number(process.env.PORT || 3000),
    APP_BASE_DOMAIN: (process.env.APP_BASE_DOMAIN || 'wedding.com')
      .trim()
      .toLowerCase(),
    TRUST_PROXY:
      process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1',
    COOKIE_SECURE:
      process.env.COOKIE_SECURE === 'true' || process.env.COOKIE_SECURE === '1',
    DATA_DIR: dataDir,
    DB_PATH: dbPath,
    UPLOAD_DIR: uploadDir,
    SESSION_SECRET:
      process.env.SESSION_SECRET ||
      'shaadilink-dev-session-secret-change-in-production',
    SESSION_TTL_HOURS: Number(process.env.SESSION_TTL_HOURS || 168),
    NODE_ENV: process.env.NODE_ENV || 'development',
  };
}
