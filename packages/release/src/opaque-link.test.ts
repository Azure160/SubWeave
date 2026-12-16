import { describe, expect, it } from 'vitest';
import {
  opaqueSubscriptionPath,
  decodeSubscriptionPath,
} from './opaque-link.js';
const pepper = new Uint8Array(32).fill(9);
describe('opaque subscription links', () => {
  it('hides internal routing, authenticates the payload and rejects tampering or a different deployment key', () => {
    const token = 'A'.repeat(43);
    const path = opaqueSubscriptionPath(
      'internal-publication',
      token,
      'mihomo',
      pepper,
    );
    expect(path).toMatch(/^\/s\/[A-Za-z0-9_-]+$/u);
    expect(path).not.toContain('internal-publication');
    expect(path).not.toContain('mihomo');
    expect(path).not.toContain(token);
    expect(decodeSubscriptionPath(path.slice(3), pepper)).toEqual({
      publicationId: 'internal-publication',
      token,
      target: 'mihomo',
    });
    const encoded = path.slice(3);
    const tampered = (encoded.startsWith('A') ? 'B' : 'A') + encoded.slice(1);
    expect(decodeSubscriptionPath(tampered, pepper)).toBeUndefined();
    expect(
      decodeSubscriptionPath(encoded, new Uint8Array(32).fill(8)),
    ).toBeUndefined();
    expect(decodeSubscriptionPath('bad', pepper)).toBeUndefined();
  });
});
