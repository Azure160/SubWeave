import { createHash, generateKeyPairSync } from 'node:crypto';

import {
  createDistributionToken,
  MemoryArtifactStore,
  MemoryDistributionTokenStore,
  MemoryReleaseStore,
} from '@subweave/release';
import { describe, expect, it, vi } from 'vitest';

import {
  createDistributionBundle,
  verifyDistributionBundle,
} from './bundle.js';
import { createBundleHandler } from './handler.js';

describe('signed distribution bundles', () => {
  it('rejects tampering and distributes with the original token', async () => {
    const releases = new MemoryReleaseStore();
    const artifacts = new MemoryArtifactStore('memory');
    const tokens = new MemoryDistributionTokenStore();
    const pepper = new Uint8Array(32).fill(7);
    const keys = generateKeyPairSync('ed25519');
    const privateKey = keys.privateKey.export({ format: 'der', type: 'pkcs8' });
    const publicKey = keys.publicKey.export({ format: 'der', type: 'spki' });
    const content = new TextEncoder().encode('proxies: []\n');
    const sha256 = createHash('sha256').update(content).digest('hex');
    const objectKey = `sha256/${sha256.slice(0, 2)}/${sha256}.yaml`;
    await artifacts.putIfAbsent(objectKey, content);
    await releases.putRelease({
      id: 'release-1',
      sequence: 1,
      publicationId: 'personal',
      compilerVersion: 'test',
      inputManifestHash: 'test',
      createdAt: '2026-01-01T00:00:00.000Z',
      plugins: [],
      diagnostics: [],
      state: 'active',
      artifacts: [
        {
          target: 'mihomo',
          mediaType: 'application/yaml',
          extension: 'yaml',
          sha256,
          size: content.byteLength,
          replicas: [{ storeId: 'memory', objectKey, verified: true }],
        },
      ],
    });
    await releases.compareAndSwapPointer('personal', null, {
      publicationId: 'personal',
      activeReleaseId: 'release-1',
      previousReleaseId: null,
      sequence: 1,
    });
    const credential = createDistributionToken(
      'token-1',
      'personal',
      pepper,
      '2026-01-01T00:00:00.000Z',
    );
    await tokens.put({
      ...credential.record,
      allowedTargets: ['mihomo'],
      sealedToken: 'must-not-leave-control-plane',
      note: 'private-note',
    });
    const bundle = await createDistributionBundle(
      'personal',
      '2026-01-01T00:00:00.000Z',
      releases,
      [artifacts],
      tokens,
      privateKey,
    );
    expect(verifyDistributionBundle(bundle, publicKey)).toBe(true);
    expect(JSON.stringify(bundle)).not.toContain(
      'must-not-leave-control-plane',
    );
    expect(JSON.stringify(bundle)).not.toContain('private-note');
    expect(bundle.tokens[0]?.allowedTargets).toEqual(['mihomo']);
    expect(
      verifyDistributionBundle({ ...bundle, sequence: 2 }, publicKey),
    ).toBe(false);

    const loader = vi.fn(() => Promise.resolve(JSON.stringify(bundle)));
    const handleBundleSubscription = createBundleHandler(loader);
    const response = await handleBundleSubscription(
      new Request(
        `https://edge.example/api/subscription?publication=personal&token=${credential.token}&target=clash`,
      ),
      {
        SUBWEAVE_BUNDLE_URL: 'https://storage.example/bundle.json',
        SUBWEAVE_BUNDLE_PUBLIC_KEY:
          Buffer.from(publicKey).toString('base64url'),
        SUBWEAVE_TOKEN_PEPPER: Buffer.from(pepper).toString('base64url'),
      },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('proxies: []\n');
    const health = await handleBundleSubscription(
      new Request('https://edge.example/api/subscription?health=1'),
      {
        SUBWEAVE_BUNDLE_URL: 'https://storage.example/bundle.json',
        SUBWEAVE_BUNDLE_PUBLIC_KEY:
          Buffer.from(publicKey).toString('base64url'),
        SUBWEAVE_TOKEN_PEPPER: Buffer.from(pepper).toString('base64url'),
      },
    );
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
    const env = {
      SUBWEAVE_BUNDLE_URL: 'https://storage.example/bundle.json',
      SUBWEAVE_BUNDLE_PUBLIC_KEY: Buffer.from(publicKey).toString('base64url'),
      SUBWEAVE_TOKEN_PEPPER: Buffer.from(pepper).toString('base64url'),
    };
    const link = `https://edge.example/s/personal/${credential.token}/clash.yaml`;
    expect(
      (await handleBundleSubscription(new Request(link), env)).status,
    ).toBe(200);
    expect(
      (
        await handleBundleSubscription(
          new Request(link, { method: 'HEAD' }),
          env,
        )
      ).status,
    ).toBe(200);
    expect(
      (await handleBundleSubscription(new Request(link + '/extra'), env))
        .status,
    ).toBe(404);
    expect(loader).toHaveBeenCalledTimes(1);
    const invalid = createBundleHandler(() =>
      Promise.resolve(JSON.stringify({ ...bundle, sequence: 2 })),
    );
    expect((await invalid(new Request(link), env)).status).toBe(503);
  });
});
