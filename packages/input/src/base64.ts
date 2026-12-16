export function decodeBase64(value: string): string | undefined {
  const normalized = value.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) return undefined;

  const withoutPadding = normalized.replace(/=+$/, '');
  const padding = '='.repeat((4 - (withoutPadding.length % 4)) % 4);

  try {
    const buffer = Buffer.from(withoutPadding + padding, 'base64');
    const canonicalInput = withoutPadding
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    const canonicalOutput = buffer.toString('base64url');
    if (canonicalInput !== canonicalOutput) return undefined;
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return undefined;
  }
}

export function decodeBase64Parameter(value: string): string | undefined {
  try {
    return decodeBase64(decodeURIComponent(value));
  } catch {
    return undefined;
  }
}
