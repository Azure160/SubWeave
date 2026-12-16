import { createHash } from 'node:crypto';

import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import {
  fetchSubscription,
  parseInputDocument,
  type SubscriptionUsage,
} from '@subweave/input';

import type {
  RefreshedRemoteSource,
  RefreshRemoteSourceOptions,
  RemoteSourceDefinition,
  SerializableSubscriptionUsage,
  SourceSnapshot,
} from './model.js';

const DEFAULT_STALE_SECONDS = 7 * 24 * 60 * 60;

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function serializeUsage(
  usage: SubscriptionUsage | undefined,
): SerializableSubscriptionUsage | undefined {
  if (!usage) return undefined;
  const used = (usage.uploadedBytes ?? 0n) + (usage.downloadedBytes ?? 0n);
  const remaining =
    usage.totalBytes === undefined
      ? undefined
      : usage.totalBytes > used
        ? usage.totalBytes - used
        : 0n;
  const basisPoints =
    usage.totalBytes && usage.totalBytes > 0n
      ? Number((used * 10_000n) / usage.totalBytes)
      : undefined;
  return {
    ...(usage.uploadedBytes !== undefined
      ? { uploadedBytes: usage.uploadedBytes.toString() }
      : {}),
    ...(usage.downloadedBytes !== undefined
      ? { downloadedBytes: usage.downloadedBytes.toString() }
      : {}),
    ...(usage.totalBytes !== undefined
      ? { totalBytes: usage.totalBytes.toString() }
      : {}),
    usedBytes: used.toString(),
    ...(remaining !== undefined
      ? { remainingBytes: remaining.toString() }
      : {}),
    ...(basisPoints !== undefined ? { usedBasisPoints: basisPoints } : {}),
    ...(usage.expiresAt ? { expiresAt: usage.expiresAt } : {}),
    ...(usage.resetDay !== undefined ? { resetDay: usage.resetDay } : {}),
  };
}

function withinStaleWindow(
  snapshot: SourceSnapshot,
  now: string,
  seconds: number,
): boolean {
  const age = Date.parse(now) - Date.parse(snapshot.fetchedAt);
  return Number.isFinite(age) && age >= 0 && age <= seconds * 1000;
}

function parseSnapshot(
  definition: RemoteSourceDefinition,
  snapshot: SourceSnapshot,
  freshness: RefreshedRemoteSource['freshness'],
  diagnostics: readonly Diagnostic[],
  now: string,
): Result<RefreshedRemoteSource> {
  const parsed = parseInputDocument({
    sourceId: definition.id,
    content: snapshot.content,
    sourceUrl: snapshot.finalUrl,
    ...(snapshot.mediaType ? { mediaType: snapshot.mediaType } : {}),
  });
  if (!parsed.ok) return parsed;
  const usage = snapshot.usage;
  const guard = definition.quotaGuard;
  const remaining = usage?.remainingBytes
    ? BigInt(usage.remainingBytes)
    : undefined;
  const validitySeconds = usage?.expiresAt
    ? Math.floor((Date.parse(usage.expiresAt) - Date.parse(now)) / 1000)
    : undefined;
  const blocked = Boolean(
    guard &&
    ((guard.maxUsedBasisPoints !== undefined &&
      (usage?.usedBasisPoints ?? 0) >= guard.maxUsedBasisPoints) ||
      (guard.minRemainingBytes !== undefined &&
        remaining !== undefined &&
        remaining < BigInt(guard.minRemainingBytes)) ||
      (guard.minValiditySeconds !== undefined &&
        validitySeconds !== undefined &&
        validitySeconds < guard.minValiditySeconds)),
  );
  const warning =
    guard?.warnUsedBasisPoints !== undefined &&
    (usage?.usedBasisPoints ?? 0) >= guard.warnUsedBasisPoints;
  const taggedNodes = parsed.value.nodes.map((node) => ({
    ...node,
    tags: [
      ...new Set([
        ...node.tags,
        ...(definition.metered ? ['subweave:metered'] : []),
        ...(warning ? ['subweave:quota-warning'] : []),
        ...(blocked ? ['subweave:quota-blocked'] : []),
      ]),
    ].sort((left, right) => left.localeCompare(right, 'en')),
  }));
  const quotaDiagnostics = blocked
    ? [
        diagnostic(
          'SOURCE_QUOTA_GUARD_BLOCKED',
          'warning',
          `Source ${definition.id} crossed its configured quota guard.`,
          {
            metadata: {
              sourceId: definition.id,
              action: guard?.action ?? 'tag',
            },
          },
        ),
      ]
    : [];
  const allDiagnostics = [
    ...diagnostics,
    ...parsed.diagnostics,
    ...quotaDiagnostics,
  ];
  return success(
    {
      source: {
        source: {
          id: definition.id,
          name: definition.name,
          priority: definition.priority,
        },
        nodes: blocked && guard?.action === 'exclude' ? [] : taggedNodes,
      },
      snapshot,
      freshness,
      diagnostics: allDiagnostics,
    },
    allDiagnostics,
  );
}

function staleFallback(
  definition: RemoteSourceDefinition,
  previous: SourceSnapshot | undefined,
  options: RefreshRemoteSourceOptions,
  reasons: readonly Diagnostic[],
): Result<RefreshedRemoteSource> | undefined {
  if (
    !previous ||
    !withinStaleWindow(
      previous,
      options.now,
      definition.staleIfErrorSeconds ?? DEFAULT_STALE_SECONDS,
    )
  )
    return undefined;
  const warning = diagnostic(
    'SOURCE_STALE_FALLBACK',
    'warning',
    `Using the last valid snapshot for source ${definition.id}.`,
    {
      metadata: {
        sourceId: definition.id,
        snapshotId: previous.id,
        causes: reasons.map(({ code }) => code).join(','),
      },
    },
  );
  return parseSnapshot(definition, previous, 'stale', [warning], options.now);
}

export async function refreshRemoteSource(
  definition: RemoteSourceDefinition,
  options: RefreshRemoteSourceOptions,
): Promise<Result<RefreshedRemoteSource>> {
  const stored = await options.store.getLatest(definition.id);
  const previous =
    stored && (stored.requestedUrl ?? stored.finalUrl) === definition.url
      ? stored
      : undefined;
  const fetched = await fetchSubscription(definition.id, definition.url, {
    ...options.fetch,
    ...(previous?.etag || previous?.lastModified
      ? {
          conditional: {
            ...(previous.etag ? { etag: previous.etag } : {}),
            ...(previous.lastModified
              ? { lastModified: previous.lastModified }
              : {}),
          },
        }
      : {}),
  });
  if (!fetched.ok) {
    return (
      staleFallback(definition, previous, options, fetched.diagnostics) ??
      fetched
    );
  }
  if (fetched.value.notModified) {
    if (!previous)
      return failure([
        diagnostic(
          'SOURCE_NOT_MODIFIED_WITHOUT_SNAPSHOT',
          'error',
          'The source returned not-modified without a cached snapshot.',
          { metadata: { sourceId: definition.id } },
        ),
      ]);
    const revalidated = { ...previous, fetchedAt: options.now };
    const parsed = parseSnapshot(
      definition,
      revalidated,
      'not-modified',
      fetched.diagnostics,
      options.now,
    );
    if (parsed.ok) await options.store.put(revalidated);
    return parsed;
  }

  const contentHash = sha256(fetched.value.content);
  const usage = serializeUsage(fetched.value.usage);
  const snapshot: SourceSnapshot = {
    id: sha256(`${definition.id}\0${options.now}\0${contentHash}`),
    sourceId: definition.id,
    fetchedAt: options.now,
    finalUrl: fetched.value.finalUrl,
    requestedUrl: definition.url,
    contentHash,
    content: fetched.value.content,
    ...(fetched.value.mediaType ? { mediaType: fetched.value.mediaType } : {}),
    ...(fetched.value.etag ? { etag: fetched.value.etag } : {}),
    ...(fetched.value.lastModified
      ? { lastModified: fetched.value.lastModified }
      : {}),
    ...(usage ? { usage } : {}),
  };
  const parsed = parseSnapshot(
    definition,
    snapshot,
    'fresh',
    fetched.diagnostics,
    options.now,
  );
  if (!parsed.ok)
    return (
      staleFallback(definition, previous, options, parsed.diagnostics) ?? parsed
    );
  await options.store.put(snapshot);
  return parsed;
}
