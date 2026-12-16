import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import {
  projectDocumentSchema,
  resolveCompositionProfile,
} from '@subweave/project';
import { readProjectState } from './project-save.js';
import { readSourcesState, readPublicationsState } from './console-sources.js';

export function createCommittedProjectReader(path: string) {
  let cached: Awaited<ReturnType<typeof build>> | undefined;
  function build(current: Awaited<ReturnType<typeof readProjectState>>) {
    const document = projectDocumentSchema.parse(
      parse(current.content, { uniqueKeys: true, maxAliasCount: 20 }),
    );
    const resolutionErrors: { profileId: string; message: string }[] = [];
    const resolved = document.commonProfileId
      ? Object.fromEntries(
          document.profiles.flatMap((profile) => {
            try {
              const value = resolveCompositionProfile(document, profile.id);
              return [
                [
                  profile.id,
                  {
                    ...value,
                    routingPlan: value.routingPlanId
                      ? document.routingPlans.find(
                          (plan) => plan.id === value.routingPlanId,
                        )
                      : undefined,
                  },
                ],
              ];
            } catch {
              resolutionErrors.push({
                profileId: profile.id,
                message:
                  '配置继承或路由引用无效。请在高级配置修复依赖；现有在线内容保持不变。',
              });
              return [];
            }
          }),
        )
      : {};

    return {
      etag: current.etag,
      document,
      data: {
        content: current.content,
        documentJson: JSON.stringify(document),
        resolvedJson: JSON.stringify(resolved),
        resolutionErrors,
      },
    };
  }
  return async () => {
    const current = await readProjectState(path);
    if (cached?.etag === current.etag) return cached;
    const built = build(current);
    cached = built;
    return built;
  };
}

const hash = (value: unknown): string =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
export async function readConsoleState(
  readProject: ReturnType<typeof createCommittedProjectReader>,
  projectPath: string,
  dataDirectory: string,
) {
  const project = await readProject();
  const [sourceResult, publicationResult] = await Promise.allSettled([
    readSourcesState(projectPath, dataDirectory, project.document),
    readPublicationsState(dataDirectory, project.document),
  ]);
  if (
    sourceResult.status !== 'fulfilled' ||
    publicationResult.status !== 'fulfilled'
  )
    throw new Error('Console snapshot could not complete');
  const sources = sourceResult.value,
    publications = publicationResult.value;
  if ((await readProject()).etag !== project.etag)
    throw new Error('Committed project changed during snapshot');
  const document = project.document;
  const profileSources = document.profiles.map((p) => [
    p.id,
    p.extends,
    p.sourceIds,
    p.nodeSelection,
    p.assignmentRuleIds,
  ]);
  const profilePolicies = document.profiles.map((p) => [
    p.id,
    p.extends,
    p.policyGroupIds,
    p.localPolicyGroupIds,
    p.additionalPolicyGroupIds,
    p.excludedPolicyGroupIds,
    p.policyGroupOverrides,
  ]);
  const profileRules = document.profiles.map((p) => [
    p.id,
    p.extends,
    p.trafficRuleIds,
    p.trafficRuleSourceIds,
    p.trafficRuleGroupIds,
    p.routingPlanId,
  ]);
  const sections = {
    nodes: hash([
      document.sources,
      document.merge,
      sources,
      profileSources,
      document.policyGroups,
      profilePolicies,
      document.assignmentRules,
      document.profiles.map((profile) => [profile.id, profile.name]),
    ]),
    policies: hash([
      document.policyGroups,
      document.assignmentRules,
      profilePolicies,
      profileSources,
      document.sources,
      sources,
    ]),
    rules: hash([
      document.trafficRules,
      document.trafficRuleSources,
      document.trafficRuleGroups,
      document.routingPlans,
      profileRules,
      profilePolicies,
      document.policyGroups.map((group) => [group.id, group.name]),
    ]),
    settings: hash(
      document.profiles.map((p) => [
        p.id,
        p.extends,
        p.settings,
        p.removeSettings,
      ]),
    ),
    subscriptions: hash([
      document.profiles,
      document.commonProfileId,
      document.defaultProfile,
      publications,
      document.outputs,
      document.publicationId,
      sources,
    ]),
    advanced: project.etag,
  };
  return {
    etag: project.etag,
    revision: hash(sections),
    sections,
    composition: project.data,
    sources,
    publications,
  };
}

/** Last complete memory snapshot. Authentication is deliberately outside this cache. */
export function createConsoleCache<T extends { revision: string }>(
  loader: () => Promise<T>,
  busy: () => boolean,
  ttlMs = 2000,
) {
  let snapshot: T | undefined;
  let generation = 0;
  let dirty = true;
  let checkedAt = 0;
  let flight: Promise<void> | undefined;
  let closed = false;
  const refresh = (): Promise<void> => {
    if (closed || (busy() && snapshot)) return Promise.resolve();
    if (flight) return flight;
    const expected = generation;
    flight = (async () => {
      try {
        const next = await loader();
        if (generation === expected && (!busy() || !snapshot)) {
          snapshot = next;
          dirty = false;
          checkedAt = Date.now();
        }
      } catch {
        /* Keep the last complete snapshot. Never expose parser errors or credentials. */
      } finally {
        flight = undefined;
      }
    })();
    return flight;
  };
  return {
    invalidate() {
      generation++;
      dirty = true;
    },
    refresh,
    async prime() {
      if (!snapshot) await refresh();
    },
    async read() {
      if (!snapshot) await refresh();
      if (!snapshot) throw new Error('Console snapshot not ready');
      if (!closed && !busy() && (dirty || Date.now() - checkedAt >= ttlMs))
        void refresh();
      // A periodic validation flight does not make an already committed snapshot stale.
      return { snapshot, updating: busy() || dirty };
    },
    async close() {
      closed = true;
      generation++;
      await flight;
      snapshot = undefined;
    },
  };
}
