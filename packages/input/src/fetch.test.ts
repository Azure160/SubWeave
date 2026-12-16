import { describe, expect, it } from 'vitest';

import {
  fetchSubscription,
  isPublicIp,
  type DnsResolver,
  type SafeHttpResponse,
  type SafeHttpTransport,
} from './index.js';

function body(value: string): AsyncIterable<Uint8Array> {
  return {
    async *[Symbol.asyncIterator]() {
      await Promise.resolve();
      yield Buffer.from(value);
    },
  };
}

function resolver(addresses: readonly string[]): DnsResolver {
  return { resolve: () => Promise.resolve(addresses) };
}

function transport(response: SafeHttpResponse): SafeHttpTransport {
  return { execute: () => Promise.resolve(response) };
}

describe('safe subscription fetch policy', () => {
  it('classifies private, reserved, and public addresses', () => {
    expect(isPublicIp('127.0.0.1')).toBe(false);
    expect(isPublicIp('169.254.169.254')).toBe(false);
    expect(isPublicIp('10.0.0.1')).toBe(false);
    expect(isPublicIp('::1')).toBe(false);
    expect(isPublicIp('fc00::1')).toBe(false);
    expect(isPublicIp('1.1.1.1')).toBe(true);
    expect(isPublicIp('2606:4700:4700::1111')).toBe(true);
  });

  it('blocks a hostname if any DNS answer is non-public', async () => {
    let called = false;
    const result = await fetchSubscription(
      'source-a',
      'https://example.com/sub',
      {
        resolver: resolver(['1.1.1.1', '127.0.0.1']),
        transport: {
          execute: () => {
            called = true;
            return Promise.reject(new Error('must not execute'));
          },
        },
      },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('FETCH_ADDRESS_BLOCKED');
    expect(called).toBe(false);
  });

  it('passes approved addresses to the rebinding-safe transport', async () => {
    let approved: readonly string[] = [];
    const result = await fetchSubscription(
      'source-a',
      'https://example.com/sub',
      {
        resolver: resolver(['1.1.1.1']),
        transport: {
          execute: (_request, addresses) => {
            approved = addresses;
            return Promise.resolve({
              status: 200,
              headers: {
                'content-type': 'text/plain; charset=utf-8',
                'subscription-userinfo':
                  'upload=1; download=2; total=10; expire=0',
              },
              body: body('vless://example'),
            });
          },
        },
      },
    );

    expect(result.ok).toBe(true);
    expect(approved).toEqual(['1.1.1.1']);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      mediaType: 'text/plain',
      subscriptionUserInfo: 'upload=1; download=2; total=10; expire=0',
    });
  });

  it('enforces the response size limit', async () => {
    const result = await fetchSubscription(
      'source-a',
      'https://example.com/sub',
      {
        resolver: resolver(['1.1.1.1']),
        transport: transport({
          status: 200,
          headers: {},
          body: body('too large'),
        }),
        maxBytes: 3,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('FETCH_BODY_INVALID');
  });

  it('forwards safe conditional validators and accepts not-modified', async () => {
    let headers: Readonly<Record<string, string>> = {};
    const result = await fetchSubscription(
      'source-a',
      'https://example.com/sub',
      {
        resolver: resolver(['1.1.1.1']),
        conditional: {
          etag: '"revision-1"',
          lastModified: 'Wed, 01 Jan 2026 00:00:00 GMT',
        },
        transport: {
          execute(request) {
            headers = request.headers;
            return Promise.resolve({
              status: 304,
              headers: {},
              body: body(''),
            });
          },
        },
      },
    );
    expect(result.ok).toBe(true);
    expect(headers['if-none-match']).toBe('"revision-1"');
    expect(headers['accept-encoding']).toBe('identity');
    if (!result.ok) return;
    expect(result.value.notModified).toBe(true);
  });
});
