import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { stringify, parse } from 'yaml';
import { fetchSubscription } from '@subweave/input';
import type * as input from '@subweave/input';
import {
  openLocalRuntime,
  publishLocalProject,
  refreshApprovedProjects,
  changeLocalPublication,
} from './runtime.js';

vi.mock('@subweave/input', async (original) => ({
  ...(await original<typeof input>()),
  fetchSubscription: vi.fn(),
}));
const dirs: string[] = [];
afterEach(async () => {
  vi.resetAllMocks();
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

it('keeps the old pointer for MATCH-only legacy sources and rejected client settings', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'subweave-validation-'));
  dirs.push(dir);
  const project = join(dir, 'project.yaml');
  const data = join(dir, 'data');
  const url = 'https://public.example/legacy.yaml';
  const upstream = (content: string) =>
    vi.mocked(fetchSubscription).mockResolvedValue({
      ok: true,
      value: { notModified: false, finalUrl: url, content },
      diagnostics: [],
    });
  const source = {
    id: 'remote',
    type: 'url',
    format: 'clash-yaml',
    url,
    targetBuiltIn: 'REJECT',
  };
  const document = {
    version: 1,
    publicationId: 'default',
    defaultProfile: 'default',
    sources: [
      {
        id: 'nodes',
        type: 'inline',
        content: 'proxies: []',
        priority: 1,
        name: 'Nodes',
      },
    ],
    profiles: [
      {
        id: 'default',
        name: 'Default',
        trafficRuleIds: { operation: 'replace', values: ['final'] },
        trafficRuleSourceIds: { operation: 'replace', values: ['remote'] },
        settings: { dns: { enable: true, nameserver: ['1.1.1.1'] } },
      },
    ],
    policyGroups: [],
    trafficRules: [{ id: 'final', matcher: 'MATCH', targetBuiltIn: 'DIRECT' }],
    trafficRuleSources: [source],
  };
  await writeFile(project, stringify(document));
  upstream('rules: ["DOMAIN,blocked.example,Dev", "MATCH,Dev"]');
  const first = await publishLocalProject(project, data);
  if (!first.ok) throw new Error(JSON.stringify(first.diagnostics));
  upstream('rules: ["MATCH,Dev"]');
  const result = await refreshApprovedProjects(project, data);
  expect(result[0]?.ok).toBe(true);
  expect(result[0]?.codes).toContain('RULE_SOURCE_STALE_FALLBACK');
  const invalid = structuredClone(document) as {
    profiles: { settings: { dns: { enable: unknown } } }[];
  };
  invalid.profiles[0]!.settings.dns.enable = 'banana';
  await writeFile(project, stringify(invalid));
  const rejected = await publishLocalProject(project, data);
  expect(rejected.ok).toBe(false);
  expect(
    rejected.diagnostics.some(
      (item) => item.location?.path === 'settings.dns.enable',
    ),
  ).toBe(true);
  const runtime = await openLocalRuntime(data);
  try {
    expect((await runtime.database.getPointer('default')).activeReleaseId).toBe(
      first.value.release.id,
    );
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
});

it('refreshes approved online rules only, keeping local priority and the last valid subscription', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'subweave-route-'));
  dirs.push(dir);
  const project = join(dir, 'subweave.yaml');
  const data = join(dir, 'data');
  const url = 'https://public.example/rules.yaml';
  const definition = {
    version: 1,
    defaultProfile: 'full',
    publicationId: 'full',
    sources: [
      {
        id: 'node',
        name: 'Node',
        type: 'inline',
        priority: 10,
        content: 'ss://YWVzLTI1Ni1nY206c2VjcmV0@edge.example.com:443#Edge',
      },
    ],
    profiles: [
      {
        id: 'full',
        name: 'Full',
        routingPlanId: 'plan',
        sourceIds: { operation: 'replace', values: ['node'] },
        trafficRuleIds: { operation: 'replace', values: ['local', 'final'] },
      },
      {
        id: 'share',
        name: 'Share',
        publicationId: 'share',
        extends: ['full'],
        routingPlanId: 'share-plan',
      },
    ],
    routingPlans: [
      { id: 'plan', name: 'Plan', groupIds: ['online'] },
      { id: 'share-plan', name: 'Share', groupIds: [] },
    ],
    policyGroups: [],
    trafficRules: [
      {
        id: 'local',
        matcher: 'DOMAIN',
        value: 'same.example',
        targetBuiltIn: 'DIRECT',
      },
      { id: 'final', matcher: 'MATCH', targetBuiltIn: 'DIRECT' },
    ],
    trafficRuleSources: [
      {
        id: 'remote',
        url,
        type: 'url',
        format: 'clash-config',
        requireRules: true,
        upstreamTargets: ['Dev'],
        targetBuiltIn: 'REJECT',
      },
    ],
    trafficRuleGroups: [
      {
        id: 'online',
        name: 'Online',
        origin: 'template',
        onlineSourceId: 'remote',
        sourceIds: ['remote'],
      },
    ],
  };
  const write = () => writeFile(project, stringify(definition));
  const upstream = (body: string) =>
    vi.mocked(fetchSubscription).mockResolvedValue({
      ok: true,
      value: { notModified: false, finalUrl: url, content: body },
      diagnostics: [],
    });
  const readRules = async (id: string) => {
    const runtime = await openLocalRuntime(data);
    try {
      const pointer = await runtime.database.getPointer(id);
      const release = await runtime.database.getRelease(
        pointer.activeReleaseId!,
      );
      const bytes = await runtime.artifacts.get(
        release!.artifacts[0]!.replicas[0]!.objectKey,
      );
      return (parse(new TextDecoder().decode(bytes)) as { rules: string[] })
        .rules;
    } finally {
      runtime.database.close();
      runtime.snapshots.close();
    }
  };
  await write();
  expect(await refreshApprovedProjects(project, data)).toEqual([]);
  upstream(
    'rules: ["DOMAIN,same.example,Dev", "DOMAIN,one.example,Dev", "MATCH,Dev"]',
  );
  const first = await publishLocalProject(project, data, 'full');
  expect(first.ok).toBe(true);
  expect(first.diagnostics.map((d) => d.code)).toContain(
    'ONLINE_RULE_EXACT_CONFLICT',
  );
  expect((await publishLocalProject(project, data, 'share')).ok).toBe(true);
  const share = await readRules('share');
  expect(share).toEqual(['DOMAIN,same.example,DIRECT', 'MATCH,DIRECT']);

  // New local rules, outbound, and newly selected upstream category are drafts only.
  definition.trafficRules[0]!.value = 'unpublished.example';
  definition.trafficRuleSources[0]!.targetBuiltIn = 'DIRECT';
  definition.trafficRuleSources[0]!.upstreamTargets.push('New');
  await write();
  upstream(
    'rules: ["DOMAIN,same.example,Dev", "DOMAIN,two.example,Dev", "DOMAIN,blocked.example,New", "MATCH,New"]',
  );
  expect(
    (await refreshApprovedProjects(project, data)).every((item) => item.ok),
  ).toBe(true);
  const refreshed = await readRules('full');
  expect(refreshed).toEqual([
    'DOMAIN,same.example,DIRECT',
    'DOMAIN,same.example,REJECT',
    'DOMAIN,two.example,REJECT',
    'MATCH,DIRECT',
  ]);
  expect(await readRules('share')).toEqual(share);

  upstream('rules: ["DOMAIN,blocked.example,New", "MATCH,New"]');
  expect((await refreshApprovedProjects(project, data))[0]?.codes).toContain(
    'RULE_SOURCE_STALE_FALLBACK',
  );
  expect(await readRules('full')).toEqual(refreshed);
  upstream('rules: ["NETWORK,banana,Dev", "MATCH,Dev"]');
  expect((await refreshApprovedProjects(project, data))[0]?.codes).toContain(
    'RULE_SOURCE_STALE_FALLBACK',
  );
  expect(await readRules('full')).toEqual(refreshed);
  if (!first.ok) throw new Error('expected an initial release');
  const runtime = await openLocalRuntime(data);
  const pointer = await runtime.database.getPointer('full');
  runtime.database.close();
  runtime.snapshots.close();
  expect(
    await changeLocalPublication(
      data,
      'full',
      pointer.activeReleaseId,
      first.value.release.id,
    ),
  ).toBe(true);
  expect(await readRules('full')).toContain('DOMAIN,one.example,REJECT');
  expect(
    (await refreshApprovedProjects(project, data)).map(
      (item) => item.profileId,
    ),
  ).toEqual(['share']);
  expect(
    await changeLocalPublication(data, 'full', first.value.release.id, null),
  ).toBe(true);
  const stopped = await openLocalRuntime(data);
  try {
    expect(
      (await stopped.database.getPointer('full')).activeReleaseId,
    ).toBeNull();
  } finally {
    stopped.database.close();
    stopped.snapshots.close();
  }
});
