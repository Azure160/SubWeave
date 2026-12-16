const SECRET_KEYS = new Set([
  'auth',
  'obfsPassword',
  'password',
  'preSharedKey',
  'privateKey',
  'token',
  'uuid',
]);

export const REDACTED = '[REDACTED]' as const;

export function redactSecrets(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item));
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SECRET_KEYS.has(key) ? REDACTED : redactSecrets(item),
      ]),
    );
  }

  return value;
}
