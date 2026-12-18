import { validClientProvider } from '@subweave/application';
import { z } from 'zod';

import type { MatchExpression } from '@subweave/compiler';

const id = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u, 'invalid identifier');
const nonEmpty = z.string().min(1).max(1024);
const stringList = z.array(z.string().min(1).max(1024)).max(10_000);
const idList = z.array(id).max(10_000);
const httpUrl = z.url().refine((value) => {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}, 'URL must use HTTP(S) and contain no embedded user credentials');

const listPatch = z.strictObject({
  operation: z.enum(['replace', 'prepend', 'append', 'remove']),
  values: idList,
});

const protocol = z.enum([
  'anytls',
  'http',
  'hysteria',
  'hysteria2',
  'shadowsocks',
  'shadowsocksr',
  'socks5',
  'trojan',
  'tuic',
  'vless',
  'vmess',
  'wireguard',
]);

const matchExpression: z.ZodType<MatchExpression> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('all'),
      expressions: z.array(matchExpression).max(100),
    }),
    z.strictObject({
      type: z.literal('any'),
      expressions: z.array(matchExpression).max(100),
    }),
    z.strictObject({ type: z.literal('not'), expression: matchExpression }),
    z.strictObject({ type: z.literal('source'), sourceIds: idList }),
    z.strictObject({ type: z.literal('node-key'), keys: stringList }),
    z.strictObject({ type: z.literal('node-id'), ids: idList }),
    z.strictObject({
      type: z.literal('name'),
      operator: z.enum(['exact', 'glob']),
      value: nonEmpty,
    }),
    z.strictObject({
      type: z.literal('protocol'),
      protocols: z.array(protocol),
    }),
    z.strictObject({ type: z.literal('server'), servers: stringList }),
    z.strictObject({
      type: z.literal('port'),
      ports: z.array(z.number().int().min(1).max(65_535)).max(65_535),
    }),
    z.strictObject({ type: z.literal('tag'), tags: stringList }),
  ]),
);

const assignmentAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('add-to-group'), groupId: id }),
  z.strictObject({ type: z.literal('remove-from-group'), groupId: id }),
  z.strictObject({ type: z.literal('add-tag'), tag: nonEmpty }),
  z.strictObject({ type: z.literal('rename'), template: nonEmpty }),
  z.strictObject({ type: z.literal('exclude') }),
]);

const sourceBase = {
  id,
  name: nonEmpty,
  priority: z.number().int().min(-1_000_000).max(1_000_000),
  namePrefix: z.string().max(128).optional(),
  nodeNames: z.record(z.string().max(128), nonEmpty).optional(),
  nodeTags: z.record(z.string().max(128), stringList).optional(),
  disabledNodeIds: idList.optional(),
};
const source = z.discriminatedUnion('type', [
  z.strictObject({
    ...sourceBase,
    type: z.literal('inline'),
    nodeSortKeys: z
      .record(
        z.string().regex(/^[a-f0-9]{32}$/),
        z.string().regex(/^[a-f0-9]{32}$/),
      )
      .optional(),
    content: z.string().max(2 * 1024 * 1024),
    managed: z.literal('personal').optional(),
  }),
  z.strictObject({
    ...sourceBase,
    type: z.literal('file'),
    file: z.string().min(1).max(4096),
  }),
  z.strictObject({
    ...sourceBase,
    type: z.literal('url'),
    url: httpUrl,
    metered: z.boolean().optional(),
    conflictPolicy: z.enum(['none', 'ip', 'ip-port']).optional(),
    staleIfErrorSeconds: z
      .number()
      .int()
      .nonnegative()
      .max(31_536_000)
      .optional(),
    quotaGuard: z
      .strictObject({
        warnUsedBasisPoints: z.number().int().min(0).max(100_000).optional(),
        maxUsedBasisPoints: z.number().int().min(0).max(100_000).optional(),
        minRemainingBytes: z.string().regex(/^\d+$/u).optional(),
        minValiditySeconds: z.number().int().nonnegative().optional(),
        action: z.enum(['tag', 'exclude']),
      })
      .optional(),
  }),
]);

const policyGroup = z.strictObject({
  id,
  name: nonEmpty,
  type: z.enum(['select', 'url-test', 'fallback', 'load-balance']),
  nodeIds: idList.optional(),
  sourceIds: idList.optional(),
  nameContains: z.string().max(256).optional(),
  memberOrder: stringList.optional(),
  groupIds: idList.optional(),
  builtIns: z
    .array(z.enum(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS']))
    .optional(),
  emptyFallback: z.enum(['DIRECT', 'REJECT', 'COMPATIBLE']).optional(),
  url: z.url().optional(),
  interval: z.number().int().positive().max(31_536_000).optional(),
  tolerance: z.number().int().nonnegative().max(60_000).optional(),
  strategy: z
    .enum(['consistent-hashing', 'round-robin', 'sticky-sessions'])
    .optional(),
});

const profile = z.strictObject({
  id,
  name: nonEmpty,
  common: z.literal(true).optional(),
  autoRefresh: z.boolean().optional(),
  followNodeEdits: z.boolean().optional(),
  archived: z.boolean().optional(),
  publicationId: id.optional(),
  outputs: z
    .array(z.enum(['mihomo', 'uri']))
    .min(1)
    .max(2)
    .refine(
      (values) => new Set(values).size === values.length,
      'duplicate output',
    )
    .optional(),
  extends: idList.optional(),
  nodeOrder: z
    .array(z.string().regex(/^[a-f0-9]{32}$/u))
    .max(10000)
    .refine((ids) => new Set(ids).size === ids.length, '节点排序不能重复')
    .optional(),
  nodeNameOverrides: z
    .record(
      z.string().regex(/^[a-f0-9]{32}$/u),
      z.string().trim().min(1).max(256),
    )
    .optional(),
  sourceIds: listPatch.optional(),
  assignmentRuleIds: listPatch.optional(),
  policyGroupIds: listPatch.optional(),
  localPolicyGroupIds: idList.optional(),
  additionalPolicyGroupIds: idList.optional(),
  excludedPolicyGroupIds: idList.optional(),
  policyGroupOverrides: z.array(policyGroup).max(1_000).optional(),
  trafficRuleIds: listPatch.optional(),
  trafficRuleSourceIds: listPatch.optional(),
  trafficRuleGroupIds: listPatch.optional(),
  routingPlanId: id.optional(),
  nodeSelection: z
    .strictObject({
      sourceIds: idList.optional(),
      nodeIds: stringList.optional(),
      followSourceIds: idList.optional(),
      excludeNodeIds: stringList.optional(),
    })
    .optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  removeSettings: stringList.optional(),
});

const assignmentRule = z.strictObject({
  id,
  priority: z.number().int().min(-1_000_000).max(1_000_000),
  sourceIds: idList.optional(),
  matcher: matchExpression,
  actions: z.array(assignmentAction).min(1).max(100),
  terminal: z.boolean(),
});

const trafficRule = z
  .strictObject({
    id,
    matcher: z.enum([
      'DOMAIN',
      'DOMAIN-SUFFIX',
      'DOMAIN-KEYWORD',
      'GEOSITE',
      'IP-CIDR',
      'IP-CIDR6',
      'GEOIP',
      'PROCESS-NAME',
      'NETWORK',
      'RULE-SET',
      'MATCH',
    ]),
    value: nonEmpty.optional(),
    targetGroupId: id.optional(),
    targetBuiltIn: z
      .enum(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'])
      .optional(),
    noResolve: z.boolean().optional(),
  })
  .refine(
    (rule) => (rule.targetGroupId ? 1 : 0) + (rule.targetBuiltIn ? 1 : 0) === 1,
    {
      message: 'exactly one traffic-rule target is required',
    },
  );

const trafficRuleGroup = z
  .strictObject({
    id,
    ownerProfileId: id.optional(),
    name: nonEmpty,
    origin: z.enum(['custom', 'base', 'template']),
    enabled: z.boolean().default(true),
    rules: z.array(trafficRule).max(100_000).default([]),
    sourceIds: idList.default([]),
    onlineSourceId: id.optional(),
    clientProvider: z
      .strictObject({
        url: z.string(),
        behavior: z.enum(['domain', 'ipcidr', 'classical']),
        format: z.enum(['yaml', 'text', 'mrs']),
        interval: z.number().int().default(86400),
        targetGroupId: id.optional(),
        targetBuiltIn: z
          .enum(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'])
          .optional(),
        confirmPublicUrl: z.literal(true),
      })
      .refine(validClientProvider, '无效的客户端清单地址、格式、出口或更新周期')
      .optional(),
  })
  .refine(
    (g) =>
      !g.clientProvider ||
      (g.origin === 'template' &&
        !g.onlineSourceId &&
        !g.rules.length &&
        !g.sourceIds.length),
    '客户端清单不能混入本地或服务端规则',
  );

const ruleSourceBase = {
  id,
  format: z.enum([
    'domain',
    'domain-suffix',
    'cidr',
    'mihomo-classical',
    'clash-yaml',
    'clash-config',
    'payload-domain',
    'payload-domain-suffix',
    'payload-cidr',
  ]),
  targetGroupId: id.optional(),
  targetBuiltIn: z.enum(['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS']).optional(),
  noResolve: z.boolean().optional(),
};
const trafficRuleSource = z
  .discriminatedUnion('type', [
    z.strictObject({
      ...ruleSourceBase,
      type: z.literal('file'),
      file: z.string().min(1).max(4096),
    }),
    z.strictObject({
      ...ruleSourceBase,
      type: z.literal('url'),
      url: httpUrl,
      upstreamTargets: z.array(nonEmpty).min(1).max(1000).optional(),
      requireRules: z.literal(true).optional(),
      staleIfErrorSeconds: z
        .number()
        .int()
        .nonnegative()
        .max(31_536_000)
        .optional(),
    }),
  ])
  .refine(
    (source) =>
      (source.targetGroupId ? 1 : 0) + (source.targetBuiltIn ? 1 : 0) === 1,
    { message: 'exactly one rule-source target is required' },
  )
  .refine(
    (source) =>
      source.format === 'clash-config'
        ? source.type === 'url' && !!source.upstreamTargets?.length
        : source.type !== 'url' || source.upstreamTargets === undefined,
    {
      message:
        'upstream targets are required only for complete online configurations',
    },
  );

export const projectDocumentSchema = z
  .strictObject({
    version: z.literal(1),
    publicationId: id,
    defaultProfile: id,
    commonProfileId: id.optional(),
    outputs: z
      .array(z.enum(['mihomo', 'uri']))
      .min(1)
      .max(2)
      .refine(
        (values) => new Set(values).size === values.length,
        'duplicate output',
      )
      .default(['mihomo']),
    sources: z.array(source).max(1_000),
    profiles: z.array(profile).min(1).max(1_000),
    assignmentRules: z.array(assignmentRule).max(10_000).default([]),
    policyGroups: z.array(policyGroup).max(1_000),
    trafficRules: z.array(trafficRule).min(1).max(100_000),
    trafficRuleSources: z.array(trafficRuleSource).max(1_000).default([]),
    trafficRuleGroups: z.array(trafficRuleGroup).max(1_000).default([]),
    routingPlans: z
      .array(
        z.strictObject({
          id,
          name: nonEmpty,
          groupIds: idList,
          ruleIds: idList.optional(),
          sourceIds: idList.optional(),
        }),
      )
      .max(1000)
      .default([]),
    materials: z
      .array(
        z.strictObject({
          id,
          name: nonEmpty,
          origin: z.enum(['local', 'url', 'inline']),
          location: z.string().max(4096).optional(),
          sourceId: id.optional(),
          ruleGroupIds: idList.default([]),
          ruleTemplate: z
            .string()
            .max(2 * 1024 * 1024)
            .optional(),
        }),
      )
      .max(1_000)
      .default([]),
    merge: z
      .strictObject({
        mode: z
          .enum(['identity', 'endpoint-protocol', 'endpoint', 'name', 'custom'])
          .optional(),
        customFields: stringList.optional(),
        resolutions: z
          .array(
            z.strictObject({
              conflictKey: nonEmpty,
              action: z.enum([
                'first-source-wins',
                'keep-all',
                'select-source',
                'merge-tags',
              ]),
              winnerSourceId: id.optional(),
            }),
          )
          .max(10_000)
          .optional(),
      })
      .optional(),
  })
  .superRefine((document, context) => {
    const common = document.profiles.filter((item) => item.common);
    if (
      common.length > 1 ||
      (document.commonProfileId
        ? common.length !== 1 || common[0]?.id !== document.commonProfileId
        : common.length !== 0)
    )
      context.addIssue({
        code: 'custom',
        path: ['commonProfileId'],
        message:
          'common configuration identity must reference its sole marked profile',
      });
    if (
      document.sources.filter(
        (item) => item.type === 'inline' && item.managed === 'personal',
      ).length > 1
    )
      context.addIssue({
        code: 'custom',
        path: ['sources'],
        message: 'only one personal node collection is allowed',
      });
    for (const key of [
      'sources',
      'profiles',
      'assignmentRules',
      'policyGroups',
      'trafficRules',
      'trafficRuleSources',
      'trafficRuleGroups',
      'routingPlans',
      'materials',
    ] as const) {
      const seen = new Set<string>();
      document[key].forEach((entry, index) => {
        if (seen.has(entry.id))
          context.addIssue({
            code: 'custom',
            path: [key, index, 'id'],
            message: 'duplicate identifier',
          });
        seen.add(entry.id);
      });
    }
    if (
      !document.profiles.some(
        (profile) => profile.id === document.defaultProfile,
      )
    )
      context.addIssue({
        code: 'custom',
        path: ['defaultProfile'],
        message: 'profile does not exist',
      });
    const publications = new Set<string>();
    const policyIds = new Set(document.policyGroups.map((group) => group.id));
    document.profiles.forEach((profile, index) => {
      if (profile.common && profile.nodeOrder?.length)
        context.addIssue({
          code: 'custom',
          path: ['profiles', index, 'nodeOrder'],
          message: '节点输出顺序仅属于订阅',
        });
      if (profile.common && Object.keys(profile.nodeNameOverrides ?? {}).length)
        context.addIssue({
          code: 'custom',
          path: ['profiles', index, 'nodeNameOverrides'],
          message: '通用名称请在节点来源维护，名称覆盖只属于输出订阅',
        });
      const overrides = new Set<string>();
      for (const [i, group] of (profile.policyGroupOverrides ?? []).entries()) {
        if (overrides.has(group.id) || !policyIds.has(group.id))
          context.addIssue({
            code: 'custom',
            path: ['profiles', index, 'policyGroupOverrides', i, 'id'],
            message: 'policy override must reference one existing policy group',
          });
        overrides.add(group.id);
      }
      if (!profile.publicationId) return;
      if (
        publications.has(profile.publicationId) ||
        (profile.id !== document.defaultProfile &&
          profile.publicationId === document.publicationId)
      )
        context.addIssue({
          code: 'custom',
          path: ['profiles', index, 'publicationId'],
          message: 'publication identifier must be unique',
        });
      publications.add(profile.publicationId);
    });
  });

/** Publication identity is explicit and deliberately not inherited. */
export function profilePublicationId(
  document: ProjectDocument,
  profileId = document.defaultProfile,
): string {
  const profile = document.profiles.find((profile) => profile.id === profileId);
  if (!profile) throw new Error('profile does not exist');
  if (profile.common)
    throw new Error('通用配置不能直接分发，请先创建输出订阅。');
  if (profile.id !== document.defaultProfile && !profile.publicationId)
    throw new Error(
      '非默认 Profile 发布或创建凭据前，必须设置独立的 publicationId',
    );
  return profile.publicationId ?? document.publicationId;
}

export type ProjectDocument = z.infer<typeof projectDocumentSchema>;
/** 控制台表单与验证器共享同一 Schema；最终仍以服务端验证为准。 */
export function projectJsonSchema() {
  return z.toJSONSchema(projectDocumentSchema, { io: 'input' });
}
export type ProjectSource = ProjectDocument['sources'][number];
export type ProjectRemoteSource = Extract<
  ProjectSource,
  { readonly type: 'url' }
>;
export type ProjectRuleSource = ProjectDocument['trafficRuleSources'][number];
export type ProjectRemoteRuleSource = Extract<
  ProjectRuleSource,
  { readonly type: 'url' }
>;
