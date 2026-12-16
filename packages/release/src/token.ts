import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import type {
  CreatedDistributionToken,
  DistributionTokenRecord,
} from './model.js';
import type { DistributionTokenStore } from './ports.js';

function digest(token: string, pepper: Uint8Array): Buffer {
  if (pepper.byteLength < 32)
    throw new Error(
      'Distribution token pepper must contain at least 32 bytes.',
    );
  return createHmac('sha256', pepper).update(token, 'utf8').digest();
}

function prefixFromDigest(value: Uint8Array): string {
  return Buffer.from(value).toString('base64url').slice(0, 16);
}

export function createDistributionToken(
  id: string,
  publicationId: string,
  pepper: Uint8Array,
  createdAt: string,
  expiresAt?: string,
): CreatedDistributionToken {
  const token = randomBytes(32).toString('base64url');
  const value = digest(token, pepper);
  return {
    token,
    record: {
      id,
      publicationId,
      prefix: prefixFromDigest(value),
      verifier: value.toString('base64url'),
      createdAt,
      ...(expiresAt ? { expiresAt } : {}),
    },
  };
}

export function tokenPrefix(token: string, pepper: Uint8Array): string {
  return prefixFromDigest(digest(token, pepper));
}

export function verifyDistributionToken(
  token: string,
  record: DistributionTokenRecord,
  pepper: Uint8Array,
  now: string,
): boolean {
  if (record.revokedAt) return false;
  const nowMs = Date.parse(now);
  const expiresMs = record.expiresAt ? Date.parse(record.expiresAt) : undefined;
  if (
    !Number.isFinite(nowMs) ||
    (expiresMs !== undefined &&
      (!Number.isFinite(expiresMs) || nowMs >= expiresMs))
  )
    return false;
  let expected: Buffer;
  try {
    expected = Buffer.from(record.verifier, 'base64url');
  } catch {
    return false;
  }
  const actual = digest(token, pepper);
  return (
    actual.byteLength === expected.byteLength &&
    timingSafeEqual(actual, expected)
  );
}

export async function authorizeDistribution(
  publicationId: string,
  token: string,
  tokens: DistributionTokenStore,
  pepper: Uint8Array,
  now: string,
  target?: string,
): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{43}$/u.test(token)) return false;
  const record = await tokens.getByPrefix(tokenPrefix(token, pepper));
  if (!record) return false;
  return (
    record.publicationId === publicationId &&
    (!record.allowedTargets ||
      (!!target && record.allowedTargets.includes(target))) &&
    verifyDistributionToken(token, record, pepper, now)
  );
}
