import { describe, expect, it } from 'vitest';
import {
  subscriptionAddresses,
  subscriptionOrigin,
} from './subscription-address.js';

describe('subscription public addresses', () => {
  it.each([
    'https://share.example.net',
    'https://share.example.net:8443',
    'http://localhost:8787',
    'http://127.0.0.1:8787',
    'http://[::1]:8787',
  ])('accepts a canonical trusted origin: %s', (value) => {
    expect(subscriptionOrigin(value)).toBe(value);
  });
  it.each([
    'https://share.example.net/',
    'https://share.example.net/path',
    'https://share.example.net?query=1',
    'https://share.example.net#fragment',
    'https://user:password@share.example.net',
    'http://share.example.net',
    'javascript:alert(1)',
    '//share.example.net',
    ' https://share.example.net',
    'not-an-origin',
  ])(
    'rejects an unsafe or ambiguous origin without echoing it: %s',
    (value) => {
      expect(() => subscriptionOrigin(value)).toThrow(
        'SUBWEAVE_SUBSCRIPTION_ORIGIN',
      );
      try {
        subscriptionOrigin(value);
      } catch (error) {
        expect(String(error)).not.toContain(value);
      }
    },
  );
  it('preserves single-domain compatibility and exact per-format paths', () => {
    expect(subscriptionOrigin(undefined)).toBeUndefined();
    expect(subscriptionOrigin('')).toBeUndefined();
    expect(
      subscriptionAddresses(undefined, '/s/one', { mihomo: '/s/one' }),
    ).toEqual({});
    expect(
      subscriptionAddresses('https://share.example.net', '/s/one', {
        mihomo: '/s/one',
        uri: '/s/two',
      }),
    ).toEqual({
      url: 'https://share.example.net/s/one',
      urls: {
        mihomo: 'https://share.example.net/s/one',
        uri: 'https://share.example.net/s/two',
      },
    });
    expect(
      subscriptionAddresses('https://share.example.net', undefined, undefined),
    ).toEqual({});
  });
  it.each([
    '//evil.example/s/token',
    '/s/../api/project',
    '/s/token?format=uri',
    'https://evil.example/s/token',
  ])('never joins an arbitrary location: %s', (value) => {
    expect(() =>
      subscriptionAddresses('https://share.example.net', value, undefined),
    ).toThrow();
  });
});
