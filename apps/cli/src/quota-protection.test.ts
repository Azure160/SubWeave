import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { stringify } from 'yaml';
import { fetchSubscription } from '@subweave/input';
import type * as input from '@subweave/input';
import {
  publishLocalProject,
  refreshApprovedProjects,
  openLocalRuntime,
} from './runtime.js';

vi.mock('@subweave/input', async (original) => ({
  ...(await original<typeof input>()),
  fetchSubscription: vi.fn(),
}));
const roots: string[] = [];
afterEach(async () => {
  vi.resetAllMocks();
  for (const root of roots.splice(0)) await rm(root, { recursive: true });
});
it('stops an approved subscription on explicit quota withdrawal instead of serving the withdrawn old artifact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'subweave-quota-stop-'));
  roots.push(root);
  const path = join(root, 'project.yaml'),
    data = join(root, 'data'),
    url = 'https://public.example/nodes';
  const content =
    'proxies: [{name: node, type: ss, server: edge.example.com, port: 443, cipher: aes-128-gcm, password: fake-only}]';
  const document = {
    version: 1,
    publicationId: 'quota',
    defaultProfile: 'output',
    sources: [
      {
        id: 'airport',
        name: 'Airport',
        priority: 1,
        type: 'url',
        url,
        metered: true,
        quotaGuard: { maxUsedBasisPoints: 9000, action: 'exclude' },
      },
    ],
    profiles: [
      {
        id: 'output',
        name: 'Output',
        autoRefresh: true,
        sourceIds: { operation: 'replace', values: ['airport'] },
        trafficRuleIds: { operation: 'replace', values: ['final'] },
      },
    ],
    policyGroups: [],
    trafficRules: [{ id: 'final', matcher: 'MATCH', targetBuiltIn: 'REJECT' }],
  };
  await writeFile(path, stringify(document));
  const respond = (used: bigint) =>
    vi.mocked(fetchSubscription).mockResolvedValue({
      ok: true,
      value: {
        finalUrl: url,
        content,
        usage: { uploadedBytes: used, downloadedBytes: 0n, totalBytes: 100n },
      },
      diagnostics: [],
    });
  respond(10n);
  const first = await publishLocalProject(path, data);
  expect(first.ok).toBe(true);
  respond(95n);
  const results = await refreshApprovedProjects(path, data);
  expect(results[0]?.codes).toContain('QUOTA_PROTECTION_STOPPED');
  const runtime = await openLocalRuntime(data);
  try {
    expect(
      (await runtime.database.getPointer('quota')).activeReleaseId,
    ).toBeNull();
    expect(runtime.database.listReleases('quota')).toHaveLength(1);
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
});
