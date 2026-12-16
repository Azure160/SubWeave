import type { CanonicalNode, Diagnostic, Result } from '@subweave/domain';
import { canonicalJson, diagnostic, failure, success } from '@subweave/domain';

import type {
  ConflictAction,
  DeduplicationMode,
  MergeOptions,
  MergeResult,
  NodeConflictCandidate,
  NodeConflictReport,
  SourceNodes,
} from './model.js';

const SECRET_FIELDS = new Set([
  'auth',
  'fingerprint',
  'password',
  'preSharedKey',
  'privateKey',
  'publicKey',
  'uuid',
]);

function normalizedName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('en');
}

function valueAtPath(node: CanonicalNode, path: string): unknown {
  let value: unknown = node;
  for (const part of path.split('.')) {
    if (typeof value !== 'object' || value === null || !(part in value))
      return undefined;
    value = (value as Readonly<Record<string, unknown>>)[part];
  }
  return value;
}

function transportIdentity(node: CanonicalNode): unknown {
  if (!('transport' in node)) return undefined;
  return node.transport;
}

function tlsServerName(node: CanonicalNode): string | undefined {
  if (
    node.protocol === 'shadowsocks' ||
    node.protocol === 'shadowsocksr' ||
    node.protocol === 'wireguard'
  )
    return undefined;
  return node.tls?.serverName;
}

function conflictKey(
  node: CanonicalNode,
  mode: DeduplicationMode,
  customFields: readonly string[],
): string {
  const endpoint = {
    server: node.server.toLocaleLowerCase('en'),
    port: node.port,
  };
  let value: unknown;
  switch (mode) {
    case 'identity':
      value = {
        ...endpoint,
        protocol: node.protocol,
        credentialFingerprint: node.fingerprint,
        transport: transportIdentity(node),
        tlsServerName: tlsServerName(node),
      };
      break;
    case 'endpoint-protocol':
      value = { ...endpoint, protocol: node.protocol };
      break;
    case 'endpoint':
      value = endpoint;
      break;
    case 'name':
      value = normalizedName(node.displayName);
      break;
    case 'custom':
      value = customFields.map((path) => [path, valueAtPath(node, path)]);
      break;
  }
  return `${mode}:${canonicalJson(value)}`;
}

function customFieldDiagnostics(
  fields: readonly string[],
): readonly Diagnostic[] {
  if (!fields.length) {
    return [
      diagnostic(
        'MERGE_CUSTOM_FIELDS_EMPTY',
        'error',
        'Custom deduplication requires at least one field.',
      ),
    ];
  }
  return fields.flatMap((path) => {
    const segments = path.split('.');
    return segments.some((segment) => SECRET_FIELDS.has(segment))
      ? [
          diagnostic(
            'MERGE_CUSTOM_FIELD_SECRET',
            'error',
            `Custom deduplication field is secret-bearing and not allowed: ${path}`,
          ),
        ]
      : [
            'server',
            'port',
            'protocol',
            'displayName',
            'sourceId',
            'sourceNodeKey',
            'tags',
            'tls.serverName',
            'transport.type',
            'transport.path',
            'transport.host',
            'transport.serviceName',
          ].includes(path)
        ? []
        : [
            diagnostic(
              'MERGE_CUSTOM_FIELD_UNSUPPORTED',
              'error',
              'Custom conflict keys may only reference supported non-secret scalar fields.',
            ),
          ];
  });
}

function sortedSources(
  sources: readonly SourceNodes[],
): readonly SourceNodes[] {
  return [...sources].sort(
    (left, right) =>
      right.source.priority - left.source.priority ||
      left.source.id.localeCompare(right.source.id, 'en'),
  );
}

function mergedTags(
  winner: CanonicalNode,
  candidates: readonly CanonicalNode[],
): CanonicalNode {
  const tags = [
    ...new Set(candidates.flatMap((candidate) => candidate.tags)),
  ].sort((a, b) => a.localeCompare(b, 'en'));
  return { ...winner, tags };
}

function resolveCandidates(
  candidates: readonly CanonicalNode[],
  action: ConflictAction,
  winnerSourceId: string | undefined,
): { readonly selected: readonly CanonicalNode[]; readonly reason: string } {
  if (action === 'keep-all') {
    return {
      selected: candidates,
      reason: 'Saved resolution keeps every candidate.',
    };
  }
  const requested = winnerSourceId
    ? candidates.find((candidate) => candidate.sourceId === winnerSourceId)
    : undefined;
  const winner = requested ?? candidates[0];
  if (!winner)
    return { selected: [], reason: 'No conflict candidate was available.' };
  if (action === 'merge-tags') {
    return {
      selected: [mergedTags(winner, candidates)],
      reason: requested
        ? 'Saved source wins and receives the union of non-secret tags.'
        : 'First source wins and receives the union of non-secret tags.',
    };
  }
  return {
    selected: [winner],
    reason: requested
      ? 'Saved resolution selects this source.'
      : 'Earlier source priority wins deterministically.',
  };
}

export function createOutputNames(
  nodes: readonly CanonicalNode[],
  sources: ReadonlyMap<string, SourceNodes['source']>,
): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  const baseCounts = new Map<string, number>();
  for (const node of nodes) {
    const key = normalizedName(node.displayName);
    baseCounts.set(key, (baseCounts.get(key) ?? 0) + 1);
  }
  const used = new Set<string>();
  for (const node of nodes) {
    let name = node.displayName;
    if ((baseCounts.get(normalizedName(name)) ?? 0) > 1) {
      const sourceName = sources.get(node.sourceId)?.name ?? node.sourceId;
      name = `${sourceName} · ${name}`;
    }
    if (used.has(normalizedName(name)))
      name = `${name} · ${node.fingerprint.slice(0, 8)}`;
    let candidate = name;
    let suffix = 2;
    while (used.has(normalizedName(candidate))) {
      candidate = `${name} · ${String(suffix)}`;
      suffix += 1;
    }
    used.add(normalizedName(candidate));
    result[node.id] = candidate;
  }
  return result;
}

function mergeLegacySourceNodes(
  sources: readonly SourceNodes[],
  options: MergeOptions = {},
): Result<MergeResult> {
  const mode = options.mode ?? 'identity';
  const customFields = options.customFields ?? [];
  const diagnostics: Diagnostic[] = [];
  if (mode === 'custom')
    diagnostics.push(...customFieldDiagnostics(customFields));
  if (mode === 'endpoint') {
    diagnostics.push(
      diagnostic(
        'MERGE_AGGRESSIVE_ENDPOINT_MODE',
        'warning',
        'Endpoint-only deduplication can merge distinct protocols or credentials.',
      ),
    );
  }
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);

  const orderedSources = sortedSources(sources);
  const sourceMap = new Map(
    orderedSources.map(({ source }) => [source.id, source]),
  );
  const buckets = new Map<string, CanonicalNode[]>();
  for (const { nodes } of orderedSources) {
    for (const node of [...nodes].sort((a, b) =>
      a.id.localeCompare(b.id, 'en'),
    )) {
      const key = conflictKey(node, mode, customFields);
      const bucket = buckets.get(key) ?? [];
      bucket.push(node);
      buckets.set(key, bucket);
    }
  }

  const resolutionMap = new Map(
    (options.resolutions ?? []).map((item) => [item.conflictKey, item]),
  );
  const nodes: CanonicalNode[] = [];
  const conflicts: NodeConflictReport[] = [];
  for (const [key, candidates] of buckets) {
    const firstCandidate = candidates[0];
    if (candidates.length === 1 && firstCandidate) {
      nodes.push(firstCandidate);
      continue;
    }
    const resolution = resolutionMap.get(key);
    if (
      resolution?.action === 'select-source' &&
      !candidates.some(
        (candidate) => candidate.sourceId === resolution.winnerSourceId,
      )
    ) {
      diagnostics.push(
        diagnostic(
          'MERGE_SELECTED_SOURCE_MISSING',
          'error',
          'Saved conflict resolution references a source that is not a candidate.',
        ),
      );
      continue;
    }
    const action = resolution?.action ?? 'first-source-wins';
    const resolved = resolveCandidates(
      candidates,
      action,
      resolution?.winnerSourceId,
    );
    nodes.push(...resolved.selected);
    const winnerIds = new Set(resolved.selected.map(({ id }) => id));
    const reportCandidates: NodeConflictCandidate[] = candidates.map(
      (candidate) => ({
        nodeId: candidate.id,
        sourceId: candidate.sourceId,
        displayName: candidate.displayName,
        selected: winnerIds.has(candidate.id),
      }),
    );
    conflicts.push({
      conflictKey: key,
      mode,
      action,
      winnerNodeIds: [...winnerIds].sort((a, b) => a.localeCompare(b, 'en')),
      candidates: reportCandidates,
      reason: resolved.reason,
    });
  }
  nodes.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  conflicts.sort((a, b) => a.conflictKey.localeCompare(b.conflictKey, 'en'));
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);
  return success(
    { nodes, conflicts, outputNames: createOutputNames(nodes, sourceMap) },
    diagnostics,
  );
}

// Compare configured addresses only: resolving DNS here would make builds
// network-dependent and could conflate unrelated accounts behind one address.
function normalizedServer(server: string): string {
  const value = server.toLowerCase().replace(/\.$/u, '');
  if (!value.includes(':')) return value;
  try {
    return new URL(`http://[${value.replace(/^\[|\]$/gu, '')}]/`).hostname;
  } catch {
    return value;
  }
}

export function mergeSourceNodes(
  sources: readonly SourceNodes[],
  options: MergeOptions = {},
): Result<MergeResult> {
  if (sources.every(({ source }) => source.conflictPolicy === undefined))
    return mergeLegacySourceNodes(sources, options);

  const legacySources = sources.filter(
    ({ source }) => source.conflictPolicy === undefined,
  );
  const legacy = legacySources.length
    ? mergeLegacySourceNodes(legacySources, options)
    : success<MergeResult>({ nodes: [], conflicts: [], outputNames: {} });
  if (!legacy.ok) return legacy;
  const legacyNodes = new Map(
    legacy.value.nodes.map((node) => [node.id, node]),
  );
  const nodes: CanonicalNode[] = [];
  const conflicts: NodeConflictReport[] = [...legacy.value.conflicts];
  const addresses = new Map<string, CanonicalNode>();
  const endpoints = new Map<string, CanonicalNode>();
  const orderedSources = sortedSources(sources);
  for (const { source, nodes: sourceNodes } of orderedSources) {
    for (const original of [...sourceNodes].sort((a, b) =>
      a.id.localeCompare(b.id, 'en'),
    )) {
      const node =
        source.conflictPolicy === undefined
          ? legacyNodes.get(original.id)
          : original;
      if (!node) continue;
      const address = normalizedServer(node.server);
      const endpoint = canonicalJson([address, node.port]);
      const winner =
        source.conflictPolicy === 'ip'
          ? addresses.get(address)
          : source.conflictPolicy === 'ip-port'
            ? endpoints.get(endpoint)
            : undefined;
      if (winner) {
        conflicts.push({
          conflictKey: `source-policy:${source.id}:${node.id}`,
          mode: source.conflictPolicy === 'ip' ? 'ip' : 'endpoint',
          action: 'first-source-wins',
          winnerNodeIds: [winner.id],
          candidates: [winner, node].map((candidate) => ({
            nodeId: candidate.id,
            sourceId: candidate.sourceId,
            displayName: candidate.displayName,
            selected: candidate.id === winner.id,
          })),
          reason: '来源冲突策略：保留排序靠前的已接纳节点。',
        });
        continue;
      }
      nodes.push(node);
      if (!addresses.has(address)) addresses.set(address, node);
      if (!endpoints.has(endpoint)) endpoints.set(endpoint, node);
    }
  }
  nodes.sort((a, b) => a.id.localeCompare(b.id, 'en'));
  conflicts.sort((a, b) => a.conflictKey.localeCompare(b.conflictKey, 'en'));
  return success(
    {
      nodes,
      conflicts,
      outputNames: createOutputNames(
        nodes,
        new Map(orderedSources.map(({ source }) => [source.id, source])),
      ),
    },
    legacy.diagnostics,
  );
}
