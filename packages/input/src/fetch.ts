import { isIP } from 'node:net';

import type { Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import { parseSubscriptionUserInfo, type SubscriptionUsage } from './usage.js';

export interface DnsResolver {
  resolve(hostname: string): Promise<readonly string[]>;
}

export interface SafeHttpRequest {
  readonly url: URL;
  readonly headers: Readonly<Record<string, string>>;
  readonly signal: AbortSignal;
}

export interface SafeHttpResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: AsyncIterable<Uint8Array>;
}

export interface SafeHttpTransport {
  /**
   * Must connect only to one of approvedAddresses while preserving the URL host
   * for TLS SNI and HTTP Host. This contract prevents DNS rebinding between
   * policy validation and connection establishment.
   */
  execute(
    request: SafeHttpRequest,
    approvedAddresses: readonly string[],
  ): Promise<SafeHttpResponse>;
}

export interface FetchSubscriptionOptions {
  readonly resolver: DnsResolver;
  readonly transport: SafeHttpTransport;
  readonly timeoutMs?: number;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  readonly userAgent?: string;
  readonly authorization?: string;
  readonly conditional?: {
    readonly etag?: string;
    readonly lastModified?: string;
  };
}

export interface FetchedSubscriptionContent {
  readonly finalUrl: string;
  readonly notModified?: false;
  readonly content: string;
  readonly mediaType?: string;
  readonly subscriptionUserInfo?: string;
  readonly usage?: SubscriptionUsage;
  readonly etag?: string;
  readonly lastModified?: string;
}

export interface NotModifiedSubscription {
  readonly finalUrl: string;
  readonly notModified: true;
}

export type FetchedSubscription =
  | FetchedSubscriptionContent
  | NotModifiedSubscription;

function ipv4Number(address: string): number {
  return (
    address
      .split('.')
      .reduce((value, part) => value * 256 + Number(part), 0) >>> 0
  );
}

function inV4Range(address: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(address) & mask) === (ipv4Number(base) & mask);
}

export function isPublicIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const blocked: readonly [string, number][] = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10],
      ['127.0.0.0', 8],
      ['169.254.0.0', 16],
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return !blocked.some(([base, bits]) => inV4Range(address, base, bits));
  }
  if (version === 6) {
    if (address.includes('%')) return false;
    const normalized = new URL(`http://[${address}]/`).hostname.slice(1, -1);
    const [left = '', right] = normalized.split('::');
    const head = left ? left.split(':') : [];
    const tail = right ? right.split(':') : [];
    const parts =
      right !== undefined
        ? [
            ...head,
            ...Array<string>(8 - head.length - tail.length).fill('0'),
            ...tail,
          ]
        : head;
    const value = BigInt(
      `0x${parts.map((part) => part.padStart(4, '0')).join('')}`,
    );
    // IPv4-mapped IPv6 must use the same policy regardless of textual spelling.
    if (value >> 32n === 0xffffn) {
      const ipv4 = Number(value & 0xffffffffn);
      return isPublicIp(
        [24, 16, 8, 0].map((shift) => (ipv4 >>> shift) & 255).join('.'),
      );
    }
    // Only global unicast; reject transition, documentation and special ranges.
    return (
      value >> 125n === 1n &&
      value >> 105n !== 0x100080n && // 2001::/23
      value >> 96n !== 0x20010db8n &&
      value >> 112n !== 0x2002n &&
      value >> 108n !== 0x3fff0n
    );
  }
  return false;
}

async function approvedAddresses(
  url: URL,
  resolver: DnsResolver,
): Promise<readonly string[]> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(hostname)) return isPublicIp(hostname) ? [hostname] : [];
  if (
    url.hostname === 'localhost' ||
    url.hostname.endsWith('.localhost') ||
    url.hostname.endsWith('.local')
  )
    return [];
  const addresses = await resolver.resolve(url.hostname);
  return addresses.length > 0 && addresses.every(isPublicIp)
    ? [...new Set(addresses)]
    : [];
}

function safeUrl(value: string): URL | undefined {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return undefined;
    return url;
  } catch {
    return undefined;
  }
}

async function readBody(
  body: AsyncIterable<Uint8Array>,
  maxBytes: number,
): Promise<string | undefined> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of body) {
    total += chunk.byteLength;
    if (total > maxBytes) return undefined;
    chunks.push(chunk);
  }
  const combined = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(combined);
  } catch {
    return undefined;
  }
}

async function fetchSubscriptionInternal(
  sourceId: string,
  inputUrl: string,
  options: FetchSubscriptionOptions,
): Promise<Result<FetchedSubscription>> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 3;
  let url = safeUrl(inputUrl);
  if (!url)
    return failure([
      diagnostic(
        'FETCH_URL_INVALID',
        'error',
        'Subscription URL must be HTTP(S) and must not contain user info.',
        { location: { sourceId } },
      ),
    ]);

  const originalOrigin = url.origin;
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    let addresses: readonly string[];
    try {
      addresses = await approvedAddresses(url, options.resolver);
    } catch {
      return failure([
        diagnostic(
          'FETCH_DNS_FAILED',
          'error',
          'Subscription hostname resolution failed.',
          { location: { sourceId } },
        ),
      ]);
    }
    if (!addresses.length)
      return failure([
        diagnostic(
          'FETCH_ADDRESS_BLOCKED',
          'error',
          'Subscription URL resolves to a non-public address.',
          { location: { sourceId } },
        ),
      ]);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    let response: SafeHttpResponse;
    try {
      response = await options.transport.execute(
        {
          url,
          signal: controller.signal,
          headers: {
            accept: 'text/yaml, application/yaml, text/plain;q=0.9, */*;q=0.1',
            'accept-encoding': 'identity',
            'user-agent': options.userAgent ?? 'SubWeave/0.1',
            ...(options.authorization && url.origin === originalOrigin
              ? { authorization: options.authorization }
              : {}),
            ...(options.conditional?.etag
              ? { 'if-none-match': options.conditional.etag }
              : {}),
            ...(options.conditional?.lastModified
              ? { 'if-modified-since': options.conditional.lastModified }
              : {}),
          },
        },
        addresses,
      );
    } catch {
      clearTimeout(timeout);
      return failure([
        diagnostic(
          'FETCH_TRANSPORT_FAILED',
          'error',
          'Subscription request failed.',
          { location: { sourceId } },
        ),
      ]);
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      clearTimeout(timeout);
      const location = response.headers.location;
      if (!location || redirects === maxRedirects)
        return failure([
          diagnostic(
            'FETCH_REDIRECT_INVALID',
            'error',
            'Subscription redirect is missing or exceeds the redirect limit.',
            { location: { sourceId } },
          ),
        ]);
      let redirected: URL | undefined;
      try {
        redirected = safeUrl(new URL(location, url).href);
      } catch {
        /* Rejected below. */
      }
      if (url.protocol === 'https:' && redirected?.protocol !== 'https:')
        redirected = undefined;
      url = redirected;
      if (!url)
        return failure([
          diagnostic(
            'FETCH_REDIRECT_INVALID',
            'error',
            'Subscription redirect target is not allowed.',
            { location: { sourceId } },
          ),
        ]);
      continue;
    }
    if (response.status === 304) {
      clearTimeout(timeout);
      return success({ finalUrl: url.href, notModified: true });
    }
    if (response.status < 200 || response.status >= 300) {
      clearTimeout(timeout);
      return failure([
        diagnostic(
          'FETCH_HTTP_STATUS',
          'error',
          `Subscription server returned HTTP ${String(response.status)}.`,
          { location: { sourceId }, metadata: { status: response.status } },
        ),
      ]);
    }

    let content: string | undefined;
    try {
      content = await readBody(response.body, maxBytes);
    } catch {
      clearTimeout(timeout);
      return failure([
        diagnostic(
          'FETCH_BODY_FAILED',
          'error',
          'Subscription response body could not be read.',
          { location: { sourceId } },
        ),
      ]);
    }
    clearTimeout(timeout);
    if (content === undefined)
      return failure([
        diagnostic(
          'FETCH_BODY_INVALID',
          'error',
          'Subscription body exceeds the size limit or is not valid UTF-8.',
          { location: { sourceId } },
        ),
      ]);
    const mediaType = response.headers['content-type']
      ?.split(';', 1)[0]
      ?.trim();
    const subscriptionUserInfo = response.headers['subscription-userinfo'];
    const etag = response.headers.etag;
    const lastModified = response.headers['last-modified'];
    const usage = parseSubscriptionUserInfo(subscriptionUserInfo);
    return success({
      finalUrl: url.href,
      content,
      ...(mediaType ? { mediaType } : {}),
      ...(subscriptionUserInfo ? { subscriptionUserInfo } : {}),
      ...(usage ? { usage } : {}),
      ...(etag ? { etag } : {}),
      ...(lastModified ? { lastModified } : {}),
    });
  }

  return failure([
    diagnostic(
      'FETCH_REDIRECT_INVALID',
      'error',
      'Subscription redirect limit exceeded.',
      { location: { sourceId } },
    ),
  ]);
}

/** One deadline includes DNS, redirects and the entire response stream. */
export async function fetchSubscription(
  sourceId: string,
  inputUrl: string,
  options: FetchSubscriptionOptions,
): Promise<Result<FetchedSubscription>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<Result<FetchedSubscription>>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(
        failure([
          diagnostic(
            'FETCH_TIMEOUT',
            'error',
            'Subscription fetch exceeded its deadline.',
            { location: { sourceId } },
          ),
        ]),
      );
    }, options.timeoutMs ?? 10_000);
  });
  try {
    return await Promise.race([
      deadline,
      fetchSubscriptionInternal(sourceId, inputUrl, {
        ...options,
        transport: {
          execute(request, addresses) {
            controller.signal.throwIfAborted();
            return options.transport.execute(
              {
                ...request,
                signal: AbortSignal.any([request.signal, controller.signal]),
              },
              addresses,
            );
          },
        },
      }),
    ]);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
