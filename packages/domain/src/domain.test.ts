import { describe, expect, it } from 'vitest';

import {
  canonicalJson,
  createCanonicalIr,
  REDACTED,
  redactSecrets,
  type VlessNode,
} from './index.js';

function vlessNode(id: string): VlessNode {
  return {
    id,
    sourceId: 'source-a',
    sourceNodeKey: `key-${id}`,
    displayName: `Node ${id}`,
    protocol: 'vless',
    server: 'example.com',
    port: 443,
    fingerprint: `fingerprint-${id}`,
    tags: [],
    extensions: {},
    uuid: '0f8fad5b-d9cb-469f-a165-70867728950e',
    transport: { type: 'tcp' },
    tls: { enabled: true, serverName: 'example.com' },
  };
}

describe('canonical IR', () => {
  it('sorts unordered identity-bearing collections deterministically', () => {
    const ir = createCanonicalIr({
      workspaceId: 'workspace-a',
      nodes: [vlessNode('node-b'), vlessNode('node-a')],
      plugins: [
        { id: 'z-plugin', version: '1.0.0' },
        { id: 'a-plugin', version: '1.0.0' },
      ],
    });

    expect(ir.nodes.map(({ id }) => id)).toEqual(['node-a', 'node-b']);
    expect(ir.plugins.map(({ id }) => id)).toEqual(['a-plugin', 'z-plugin']);
  });

  it('serializes object keys deterministically and bigint as decimal text', () => {
    expect(canonicalJson({ z: 1, nested: { b: 2, a: 1 }, a: 2n })).toBe(
      '{"a":"2","nested":{"a":1,"b":2},"z":1}',
    );
  });
});

describe('secret redaction', () => {
  it('redacts nested secrets without mutating public fields', () => {
    const redacted = redactSecrets({
      name: 'safe',
      password: 'secret',
      nested: { uuid: 'private', server: 'example.com' },
    });

    expect(redacted).toEqual({
      name: 'safe',
      password: REDACTED,
      nested: { uuid: REDACTED, server: 'example.com' },
    });
  });
});
