import { createHash } from 'node:crypto';

import { canonicalJson, type CanonicalNode } from '@subweave/domain';

export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function sourceNodeKey(
  protocol: string,
  server: string,
  port: number,
): string {
  return `${protocol}:${server.toLowerCase()}:${String(port)}`;
}

export function nodeIdentity(
  sourceId: string,
  key: string,
  identityFields: Readonly<Record<string, unknown>>,
): { readonly id: string; readonly fingerprint: string } {
  return {
    id: sha256(`${sourceId}\0${key}\0${canonicalJson(identityFields)}`).slice(
      0,
      32,
    ),
    fingerprint: sha256(canonicalJson(identityFields)),
  };
}

/** Names and list positions can change without changing the connection identity. */
export function connectionIdentity(node: CanonicalNode): CanonicalNode {
  const ignored = new Set([
    'id',
    'fingerprint',
    'sourceId',
    'sourceNodeKey',
    'displayName',
    'tags',
    'extensions',
    // Resolver preference was previously an extension. Keep existing node IDs
    // stable when upgrading the mapping; it is not a different credential.
    'ipVersion',
    // Previously an extension; SpiderX is a client fallback path, not a credential.
    'spx',
  ]);
  const connection = {
    ...Object.fromEntries(
      Object.entries(node).filter(([key]) => !ignored.has(key)),
    ),
    server: node.server.toLowerCase(),
  };
  return {
    ...node,
    ...nodeIdentity(node.sourceId, node.sourceNodeKey, connection),
  };
}
