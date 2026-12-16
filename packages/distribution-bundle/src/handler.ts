import { createHash } from 'node:crypto';

import {
  fetchSubscription,
  nodeDnsResolver,
  NodeSafeHttpTransport,
} from '@subweave/input';
import {
  tokenPrefix,
  verifyDistributionToken,
  decodeSubscriptionPath,
} from '@subweave/release';

import { type DistributionBundle, verifyDistributionBundle } from './bundle.js';

export interface BundleEnvironment {
  readonly SUBWEAVE_BUNDLE_URL: string;
  readonly SUBWEAVE_BUNDLE_PUBLIC_KEY: string;
  readonly SUBWEAVE_TOKEN_PEPPER: string;
  readonly SUBWEAVE_BUNDLE_AUTHORIZATION?: string;
}

const MAX_BUNDLE_BYTES = 16 * 1024 * 1024;
export type BundleLoader = (environment: BundleEnvironment) => Promise<string>;

async function fetchBundle(environment: BundleEnvironment): Promise<string> {
  const url = new URL(environment.SUBWEAVE_BUNDLE_URL);
  if (url.protocol !== 'https:') throw new Error('Bundle URL must use HTTPS.');
  const result = await fetchSubscription('distribution-bundle', url.href, {
    resolver: nodeDnsResolver,
    transport: new NodeSafeHttpTransport(),
    maxRedirects: 0,
    maxBytes: MAX_BUNDLE_BYTES,
    timeoutMs: 10_000,
    ...(environment.SUBWEAVE_BUNDLE_AUTHORIZATION
      ? { authorization: environment.SUBWEAVE_BUNDLE_AUTHORIZATION }
      : {}),
  });
  if (!result.ok || result.value.notModified)
    throw new Error('Bundle fetch failed.');
  return result.value.content;
}

function secret(value: string): Uint8Array {
  const bytes = Buffer.from(value, 'base64url');
  if (bytes.byteLength < 32) throw new Error('Token pepper is invalid.');
  return bytes;
}

/** Isolated cache; only verified bundles are cached, and concurrent refreshes coalesce. */
export function createBundleHandler(loader: BundleLoader = fetchBundle) {
  let cached:
    | { key: string; expires: number; value: DistributionBundle }
    | undefined;
  let pending:
    | { key: string; promise: Promise<DistributionBundle> }
    | undefined;

  async function load(
    environment: BundleEnvironment,
  ): Promise<DistributionBundle> {
    const key = createHash('sha256')
      .update(
        JSON.stringify([
          environment.SUBWEAVE_BUNDLE_URL,
          environment.SUBWEAVE_BUNDLE_PUBLIC_KEY,
          environment.SUBWEAVE_BUNDLE_AUTHORIZATION ?? '',
        ]),
      )
      .digest('hex');
    if (cached?.key === key && cached.expires > Date.now()) return cached.value;
    if (pending?.key === key) return pending.promise;
    const promise = (async () => {
      const text = await loader(environment);
      if (Buffer.byteLength(text) > MAX_BUNDLE_BYTES)
        throw new Error('Bundle is too large.');
      const candidate: unknown = JSON.parse(text);
      if (
        !verifyDistributionBundle(
          candidate,
          Buffer.from(environment.SUBWEAVE_BUNDLE_PUBLIC_KEY, 'base64url'),
        )
      )
        throw new Error('Bundle signature or integrity is invalid.');
      cached = { key, expires: Date.now() + 60_000, value: candidate };
      return candidate;
    })();
    const entry = { key, promise };
    pending = entry;
    try {
      return await promise;
    } finally {
      if (pending === entry) pending = undefined;
    }
  }

  return async function handle(
    request: Request,
    environment: BundleEnvironment,
  ): Promise<Response> {
    const headers = {
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
    };
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, {
        status: 405,
        headers: { ...headers, allow: 'GET, HEAD' },
      });
    const url = new URL(request.url);
    if (
      url.pathname === '/healthz' ||
      (url.pathname === '/api/subscription' && url.searchParams.has('health'))
    )
      return new Response(
        request.method === 'HEAD' ? null : '{"status":"ok"}',
        { headers: { ...headers, 'content-type': 'application/json' } },
      );
    const path = url.pathname.split('/').filter(Boolean);
    const opaque =
      path[0] === 's' && path.length === 2
        ? decodeSubscriptionPath(
            path[1] ?? '',
            secret(environment.SUBWEAVE_TOKEN_PEPPER),
          )
        : undefined;
    const pathRequest =
      path[0] === 's' &&
      (path.length === 2 || path.length === 3 || path.length === 4);
    const queryRequest = url.pathname === '/api/subscription';
    if (!pathRequest && !queryRequest)
      return new Response(null, { status: 404, headers });
    const publicationId =
      opaque?.publicationId ??
      (pathRequest ? path[1] : url.searchParams.get('publication'));
    const token =
      opaque?.token ?? (pathRequest ? path[2] : url.searchParams.get('token'));
    const requested = (
      opaque?.target ??
      url.searchParams.get('format') ??
      url.searchParams.get('target') ??
      (pathRequest ? path[3] : undefined) ??
      'mihomo'
    ).replace(/\.(?:ya?ml|txt)$/u, '');
    const target = ['mihomo', 'clash', 'clash-meta'].includes(requested)
      ? 'mihomo'
      : ['uri', 'links', 'uri.txt'].includes(requested)
        ? 'uri'
        : undefined;
    const queryFormat =
      url.searchParams.get('format') ?? url.searchParams.get('target');
    if (
      opaque &&
      queryFormat !== null &&
      (['clash', 'clash-meta'].includes(queryFormat)
        ? 'mihomo'
        : ['links', 'uri.txt'].includes(queryFormat)
          ? 'uri'
          : queryFormat) !== opaque.target
    )
      return new Response(null, { status: 404, headers });
    if (
      !publicationId ||
      !token ||
      !target ||
      !/^[A-Za-z0-9_-]{43}$/u.test(token)
    )
      return new Response(null, { status: 404, headers });
    try {
      const bundle = await load(environment);
      const pepper = secret(environment.SUBWEAVE_TOKEN_PEPPER);
      const record = bundle.tokens.find(
        ({ prefix }) => prefix === tokenPrefix(token, pepper),
      );
      if (
        bundle.publicationId !== publicationId ||
        record?.publicationId !== publicationId ||
        (record.allowedTargets !== undefined &&
          !record.allowedTargets.includes(target)) ||
        !verifyDistributionToken(
          token,
          record,
          pepper,
          new Date().toISOString(),
        )
      )
        return new Response(null, { status: 404, headers });
      const artifact = bundle.artifacts.find((item) => item.target === target);
      if (!artifact) return new Response(null, { status: 404, headers });
      const etag = `"sha256-${artifact.sha256}"`;
      const responseHeaders = {
        ...headers,
        'cache-control': 'private, no-cache',
        'content-type': artifact.mediaType,
        'content-disposition': 'attachment; filename="clash.yaml"',
        etag,
      };
      if (request.headers.get('if-none-match') === etag)
        return new Response(null, { status: 304, headers: responseHeaders });
      return new Response(
        request.method === 'HEAD'
          ? null
          : Buffer.from(artifact.content, 'base64'),
        { headers: responseHeaders },
      );
    } catch {
      return new Response(null, { status: 503, headers });
    }
  };
}

export const handleBundleSubscription = createBundleHandler();
