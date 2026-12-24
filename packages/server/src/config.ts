import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LogLevel } from './log.js';

export interface Config {
  port: number;
  host: string;
  dataDir: string;
  /** Directory containing the built web app (index.html), or null to serve the API only. */
  webDist: string | null;
  /** Extra origins allowed to make cross-origin requests ('*' = any). Localhost origins are added outside production. */
  corsOrigins: string[] | '*';
  production: boolean;
  logLevel: LogLevel;
  /** Per-socket token bucket. */
  rateLimit: { perSecond: number; burst: number };
  maxRoomsCreatedPerClientPerHour: number;
  maxRooms: number;
  maxMembersPerRoom: number;
}

const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error', 'silent'];

function intFromEnv(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

/**
 * Web app lookup order: $WEB_DIST, then `../public` next to the server bundle (Docker: /app/dist -> /app/public),
 * then `../../web/dist` (monorepo: packages/server/{src,dist} -> packages/web/dist).
 */
export function resolveWebDist(env: NodeJS.ProcessEnv): string | null {
  if (env.WEB_DIST) return resolve(env.WEB_DIST);
  const here = dirname(fileURLToPath(import.meta.url));
  for (const candidate of [join(here, '..', 'public'), join(here, '..', '..', 'web', 'dist')]) {
    if (existsSync(join(candidate, 'index.html'))) return candidate;
  }
  return null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const cors = (env.CORS_ORIGIN ?? '').trim();
  const logLevel = (env.LOG_LEVEL ?? 'info') as LogLevel;
  return {
    port: intFromEnv(env.PORT, 3000),
    host: env.HOST || '0.0.0.0',
    dataDir: resolve(env.DATA_DIR || './data'),
    webDist: resolveWebDist(env),
    corsOrigins: cors === '*' ? '*' : cors.split(',').map((s) => s.trim()).filter(Boolean),
    production,
    logLevel: LOG_LEVELS.includes(logLevel) ? logLevel : 'info',
    rateLimit: { perSecond: 20, burst: 40 },
    maxRoomsCreatedPerClientPerHour: intFromEnv(env.MAX_ROOMS_PER_CLIENT_PER_HOUR, 20),
    maxRooms: intFromEnv(env.MAX_ROOMS, 2000),
    maxMembersPerRoom: 32,
  };
}

const DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function isCorsOriginAllowed(config: Config, origin: string): boolean {
  if (config.corsOrigins === '*') return true;
  if (config.corsOrigins.includes(origin)) return true;
  return !config.production && DEV_ORIGIN.test(origin);
}
