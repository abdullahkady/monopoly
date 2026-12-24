import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Store } from './db.js';

export interface Identity {
  clientId: string;
  clientSecret: string;
  created: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SECRET_RE = /^[A-Za-z0-9_-]{20,128}$/;

function hashSecret(secret: string): Buffer {
  return createHash('sha256').update(secret, 'utf8').digest();
}

/** Reuse the identity from the handshake `auth` if its secret matches, otherwise issue a new one. */
export function authenticate(store: Store, auth: unknown, now: number): Identity {
  const a = (typeof auth === 'object' && auth !== null ? auth : {}) as Record<string, unknown>;
  const { clientId, clientSecret } = a;
  if (typeof clientId === 'string' && typeof clientSecret === 'string' && UUID_RE.test(clientId) && SECRET_RE.test(clientSecret)) {
    const row = store.getClient(clientId);
    if (row) {
      const stored = Buffer.from(row.secret_hash, 'hex');
      const given = hashSecret(clientSecret);
      if (stored.length === given.length && timingSafeEqual(stored, given)) {
        store.touchClient(clientId, now);
        return { clientId, clientSecret, created: false };
      }
    }
  }
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  store.insertClient(id, hashSecret(secret).toString('hex'), now);
  return { clientId: id, clientSecret: secret, created: true };
}
