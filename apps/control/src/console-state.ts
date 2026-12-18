import { createHash } from 'node:crypto';
import { parse } from 'yaml';
import {
  type ProjectDocument,
  projectDocumentSchema,
  resolveCompositionProfile,
} from '@subweave/project';
import { readProjectState } from './project-save.js';
import { readSourcesState, readPublicationsState } from './console-sources.js';

// Editor commands carry only deltas; the server always applies them to the
// committed document. Keep exception rows used by the subscription editor.
export function editorDocument(document: ProjectDocument) {
  const exceptions = new Set(
    document.profiles.flatMap((p) =>
      !p.common && p.trafficRuleGroupIds?.operation === 'prepend'
        ? p.trafficRuleGroupIds.values
        : [],
    ),
  );
  return JSON.stringify({
    ...document,
    sources: document.sources.map((source) =>
      source.type === 'inline' ? { ...source, content: undefined } : source,
    ),
    trafficRuleGroups: document.trafficRuleGroups.map((group) =>
      exceptions.has(group.id) || group.rules.length === 0
        ? group
        : { ...group, ruleCount: group.rules.length, rules: undefined },
    ),
  });
}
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
      editorJson: editorDocument(document),
      resolved: resolved as Record<
        string,
        Pick<
          ReturnType<typeof resolveCompositionProfile>,
          'sourceIds' | 'nodeSelection' | 'policyGroupIds' | 'settings'
        >
      >,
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
  // The landing page needs counts and status only. Never serialize the project,
  // resolved profiles, source URLs or publication credentials in this response.
  const overview =
    document.commonProfileId && !project.data.resolutionErrors.length
      ? document.profiles
          .filter((p) => !p.common)
          .map((p) => {
            const resolved = project.resolved[p.id];
            if (!resolved) throw new Error('Missing resolved profile');
            const selection = resolved.nodeSelection;
            const fixed = selection?.nodeIds && new Set(selection.nodeIds);
            const excluded = new Set(selection?.excludeNodeIds);
            let count = 0;
            for (const source of sources.sources) {
              if (
                !resolved.sourceIds.includes(source.id) ||
                (selection?.sourceIds &&
                  !selection.sourceIds.includes(source.id))
              )
                continue;
              const disabled = new Set(
                document.sources.find((item) => item.id === source.id)
                  ?.disabledNodeIds,
              );
              const follow = selection?.followSourceIds?.includes(source.id);
              for (const node of source.nodes ?? []) {
                if (
                  !disabled.has(node.id) &&
                  !excluded.has(node.id) &&
                  (!fixed || follow || fixed.has(node.id))
                )
                  count++;
              }
            }
            const publicationId =
              p.publicationId ??
              (p.id === document.defaultProfile
                ? document.publicationId
                : undefined);
            return {
              id: p.id,
              name: p.name,
              count,
              groupCount: resolved.policyGroupIds.length,
              outputs: p.outputs ?? document.outputs,
              ...(publicationId ? { publicationId } : {}),
              ...(p.followNodeEdits ? { followNodeEdits: true } : {}),
              ...(p.autoRefresh ? { autoRefresh: true } : {}),
              ...(p.policyGroupOverrides?.length ||
              p.additionalPolicyGroupIds?.length ||
              p.excludedPolicyGroupIds?.length
                ? { customPolicies: true }
                : {}),
              ...(Object.keys(p.settings ?? {}).length
                ? { settingsMode: 'override' }
                : p.removeSettings?.some((key) =>
                      Object.hasOwn(
                        project.resolved[document.commonProfileId ?? '']
                          ?.settings ?? {},
                        key,
                      ),
                    )
                  ? { settingsMode: 'remove' }
                  : {}),
              live: publications.publications.some(
                (item) => item.id === publicationId && item.activeReleaseId,
              ),
              selection: p.nodeSelection?.followSourceIds?.length
                ? p.nodeSelection.nodeIds?.length
                  ? '固定 + 跟随来源'
                  : '跟随来源'
                : p.nodeSelection?.nodeIds
                  ? '固定选择'
                  : '动态范围',
              routing: p.routingPlanId
                ? '单独路由'
                : p.trafficRuleGroupIds?.operation === 'prepend'
                  ? '通用路由 + 本订阅例外'
                  : '通用路由',
            };
          })
      : undefined;
  return {
    overview,
    editorJson: project.editorJson,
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
