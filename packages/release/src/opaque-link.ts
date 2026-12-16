import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';

function key(pepper: Uint8Array) {
  if (pepper.byteLength < 32) throw new Error('Invalid link encryption key');
  return createHmac('sha256', pepper)
    .update('subweave/opaque-subscription/v1')
    .digest();
}

export function opaqueSubscriptionPath(
  publicationId: string,
  token: string,
  target: string,
  pepper: Uint8Array,
  storedNonce?: Uint8Array,
): string {
  const nonce = storedNonce ?? randomBytes(12);
  if (nonce.byteLength !== 12) throw new Error('Invalid opaque link nonce');
  const cipher = createCipheriv('aes-256-gcm', key(pepper), nonce);
  cipher.setAAD(Buffer.from('subweave/s/v1'));
  const bytes = Buffer.concat([
    cipher.update(JSON.stringify([publicationId, token, target]), 'utf8'),
    cipher.final(),
  ]);
  return (
    '/s/' +
    Buffer.concat([nonce, cipher.getAuthTag(), bytes]).toString('base64url')
  );
}

export function decodeSubscriptionPath(
  value: string,
  pepper: Uint8Array,
): { publicationId: string; token: string; target: string } | undefined {
  if (!/^[A-Za-z0-9_-]{80,2048}$/u.test(value)) return undefined;
  try {
    const bytes = Buffer.from(value, 'base64url');
    if (bytes.toString('base64url') !== value) return undefined;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key(pepper),
      bytes.subarray(0, 12),
    );
    decipher.setAAD(Buffer.from('subweave/s/v1'));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data: unknown = JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]).toString('utf8'),
    );
    if (
      !Array.isArray(data) ||
      data.length !== 3 ||
      !data.every((item) => typeof item === 'string')
    )
      return undefined;
    const [publicationId, token, target] = data as [string, string, string];
    if (
      !/^[A-Za-z0-9_-]{43}$/u.test(token) ||
      !['mihomo', 'uri'].includes(target) ||
      publicationId.length > 128
    )
      return undefined;
    return { publicationId, token, target };
  } catch {
    return undefined;
  }
}
