import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { closeDb, resetDbForTests } from '../src/db/client.js';
import { seedDatabase } from '../src/db/seed.js';

export interface TempTestEnv {
  tmpDir: string;
  db: DatabaseSync;
  cleanup: () => void;
}

export function createTempTestEnv(seed = true): TempTestEnv {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaadi-test-'));
  const db = resetDbForTests(tmpDir, true);
  if (seed) {
    seedDatabase(db);
  }
  return {
    tmpDir,
    db,
    cleanup: () => {
      closeDb();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

export interface RunningTestServer {
  port: number;
  baseUrl: string;
  close: () => Promise<void>;
}

export async function startTestServer(app: Express): Promise<RunningTestServer> {
  const server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  return {
    port: addr.port,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export interface RawHttpRequestOptions {
  method?: string;
  path: string;
  headers?: Record<string, string | string[]>;
  body?: unknown;
}

export interface RawHttpResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  setCookies: string[];
  text: string;
  json: <T = unknown>() => T;
}

export function rawHttpRequest(
  port: number,
  opts: RawHttpRequestOptions,
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string | string[]> = {
      ...(opts.headers ?? {}),
    };

    let payload: string | undefined;
    if (opts.body !== undefined) {
      payload =
        typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
      if (!headers['content-type'] && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      headers['Content-Length'] = Buffer.byteLength(payload).toString();
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method: opts.method ?? 'GET',
        path: opts.path,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const rawCookies = res.headers['set-cookie'];
          const setCookies = Array.isArray(rawCookies)
            ? rawCookies
            : rawCookies
              ? [rawCookies]
              : [];
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            setCookies,
            text,
            json: <T = unknown>() => JSON.parse(text) as T,
          });
        });
      },
    );

    req.on('error', reject);
    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

export function extractCookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0] ?? '';
}
