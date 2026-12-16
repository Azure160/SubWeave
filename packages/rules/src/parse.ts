import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';
import { parse } from 'yaml';
import { ruleConditionError } from '@subweave/target-mihomo';

import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import type {
  MihomoRuleMatcher,
  MihomoTrafficRule,
} from '@subweave/target-mihomo';

export type RuleSourceFormat =
  | 'domain'
  | 'domain-suffix'
  | 'cidr'
  | 'mihomo-classical'
  | 'clash-yaml'
  | 'clash-config'
  | 'payload-domain'
  | 'payload-domain-suffix'
  | 'payload-cidr';

export type RuleTarget =
  | { readonly targetGroupId: string; readonly targetBuiltIn?: never }
  | {
      readonly targetBuiltIn: 'DIRECT' | 'REJECT' | 'REJECT-DROP' | 'PASS';
      readonly targetGroupId?: never;
    };

export interface ParseRuleSourceInput {
  readonly sourceId: string;
  readonly content: string;
  readonly format: RuleSourceFormat;
  readonly target: RuleTarget;
  readonly noResolve?: boolean;
  readonly maxRules?: number;
  readonly upstreamTargets?: readonly string[];
  readonly requireRules?: boolean;
}

const CLASSICAL_MATCHERS = new Set<MihomoRuleMatcher>([
  'DOMAIN',
  'DOMAIN-SUFFIX',
  'DOMAIN-KEYWORD',
  'GEOSITE',
  'IP-CIDR',
  'IP-CIDR6',
  'GEOIP',
  'PROCESS-NAME',
  'NETWORK',
]);

function normalizedDomain(value: string): string | undefined {
  const stripped = value.replace(/^\+\./u, '').replace(/^\./u, '');
  const domain = domainToASCII(stripped).toLowerCase();
  if (
    !domain ||
    domain.length > 253 ||
    domain
      .split('.')
      .some(
        (label) =>
          !label ||
          label.length > 63 ||
          !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(label),
      )
  )
    return undefined;
  return domain;
}

function normalizedCidr(
  value: string,
): { matcher: 'IP-CIDR' | 'IP-CIDR6'; value: string } | undefined {
  const [address, prefix, extra] = value.split('/');
  if (!address || !prefix || extra !== undefined || !/^\d{1,3}$/u.test(prefix))
    return undefined;
  const version = isIP(address);
  const bits = Number(prefix);
  if ((version === 4 && bits <= 32) || (version === 6 && bits <= 128))
    return {
      matcher: version === 4 ? 'IP-CIDR' : 'IP-CIDR6',
      value: `${address}/${prefix}`,
    };
  return undefined;
}

function sourceLines(
  content: string,
): readonly { line: number; value: string }[] {
  return content.split(/\r?\n/u).flatMap((raw, index) => {
    const value = raw.trim();
    return !value || value.startsWith('#') || value.startsWith('//')
      ? []
      : [{ line: index + 1, value }];
  });
}

function yamlLines(
  content: string,
  key: 'rules' | 'payload' | 'either',
  max: number,
): string[] {
  const document: unknown = parse(content, {
    uniqueKeys: true,
    maxAliasCount: 20,
  });
  if (!document || typeof document !== 'object')
    throw new Error('需要 YAML 对象');
  const entries: unknown =
    key !== 'payload' && 'rules' in document
      ? document.rules
      : key !== 'rules' && 'payload' in document
        ? document.payload
        : undefined;
  if (
    !Array.isArray(entries) ||
    entries.length > max ||
    !entries.every(
      (rule) =>
        typeof rule === 'string' &&
        rule.length <= 4096 &&
        !/[\r\n]/u.test(rule),
    )
  )
    throw new Error('需要有效的 rules 或 payload 字符串列表');
  return entries as string[];
}

export function listUpstreamRuleTargets(content: string, maxRules = 100_000) {
  const counts = new Map<string, number>();
  for (const line of yamlLines(content, 'rules', maxRules)) {
    const fields = line.split(',').map((field) => field.trim());
    if (fields[0] === 'MATCH') continue;
    const target = fields.at(fields.at(-1) === 'no-resolve' ? -2 : -1);
    if (!target || fields.length < 3 || target.length > 1024)
      throw new Error('公开配置存在无法识别出口的规则，请检查规则格式');
    counts.set(target, (counts.get(target) ?? 0) + 1);
    if (counts.size > 1000) throw new Error('上游出口分类过多');
  }
  return [...counts].map(([name, count]) => ({ name, count }));
}

export function parseRuleSource(
  input: ParseRuleSourceInput,
): Result<readonly MihomoTrafficRule[]> {
  const diagnostics: Diagnostic[] = [];
  const rules: MihomoTrafficRule[] = [];
  const seen = new Set<string>();
  const maxRules = input.maxRules ?? 100_000;
  let content = input.content;
  const format = input.format.startsWith('payload-')
    ? input.format.slice('payload-'.length)
    : input.format;
  if (
    input.format === 'clash-yaml' ||
    input.format === 'clash-config' ||
    input.format.startsWith('payload-')
  ) {
    try {
      let entries = yamlLines(
        content,
        input.format === 'clash-config'
          ? 'rules'
          : input.format === 'clash-yaml'
            ? 'either'
            : 'payload',
        maxRules,
      );
      // Remote templates cannot replace local fallback or choose an outbound.
      const omitted = entries.filter(
        (rule) => rule.split(',')[0]?.trim() === 'MATCH',
      );
      entries = entries.filter(
        (rule) => rule.split(',')[0]?.trim() !== 'MATCH',
      );
      if (input.format === 'clash-config') {
        const found = new Set<string>();
        const approved = new Set(input.upstreamTargets ?? []);
        entries = entries.filter((rule) => {
          const fields = rule.split(',').map((field) => field.trim());
          const target = fields.at(fields.at(-1) === 'no-resolve' ? -2 : -1);
          if (!target || !approved.has(target)) return false;
          if (fields.length !== (fields.at(-1) === 'no-resolve' ? 4 : 3))
            throw new Error('选中的上游规则含未支持的参数');
          found.add(target);
          return true;
        });
        if (!approved.size || found.size !== approved.size)
          return failure([
            diagnostic(
              'RULE_TEMPLATE_SELECTION_CHANGED',
              'error',
              '已选的上游出口分类消失或没有规则；请重新预览和确认。',
            ),
          ]);
      }
      content = entries.join('\n');
      if (omitted.length)
        diagnostics.push(
          diagnostic(
            'RULE_TEMPLATE_MATCH_IGNORED',
            'warning',
            '模板中的 MATCH 已忽略，统一使用本地兜底。',
          ),
        );
    } catch {
      return failure([
        diagnostic(
          'RULE_TEMPLATE_INVALID',
          'error',
          '模板必须包含有效的 rules 或 payload 字符串列表。',
        ),
      ]);
    }
  }
  for (const { line, value } of sourceLines(content)) {
    if (value.length > 4096) {
      diagnostics.push(
        diagnostic(
          'RULE_SOURCE_LINE_TOO_LONG',
          'error',
          'Rule source line exceeds 4096 characters.',
          {
            location: { sourceId: input.sourceId, line },
          },
        ),
      );
      continue;
    }
    let matcher: MihomoRuleMatcher;
    let normalized: string | undefined;
    let noResolve = input.noResolve;
    if (format === 'domain' || format === 'domain-suffix') {
      matcher = format === 'domain' ? 'DOMAIN' : 'DOMAIN-SUFFIX';
      normalized = normalizedDomain(value);
    } else if (format === 'cidr') {
      const ipVersion = isIP(value);
      const cidr = normalizedCidr(
        ipVersion ? `${value}/${ipVersion === 4 ? '32' : '128'}` : value,
      );
      matcher = cidr?.matcher ?? 'IP-CIDR';
      normalized = cidr?.value;
      noResolve = input.noResolve ?? true;
    } else {
      const fields = value.split(',').map((field) => field.trim());
      const candidate = fields[0] as MihomoRuleMatcher | undefined;
      matcher = candidate ?? 'DOMAIN';
      normalized = fields[1];
      noResolve = input.noResolve ?? fields.includes('no-resolve');
      if (
        !CLASSICAL_MATCHERS.has(matcher) ||
        !normalized ||
        fields.length < 2 ||
        fields.length > 4 ||
        (fields.length === 4 && fields[3] !== 'no-resolve') ||
        fields.slice(1).some((field) => !field)
      )
        normalized = undefined;
      if (normalized && (matcher === 'DOMAIN' || matcher === 'DOMAIN-SUFFIX'))
        normalized = normalizedDomain(normalized);
      if (normalized && (matcher === 'IP-CIDR' || matcher === 'IP-CIDR6')) {
        const cidr = normalizedCidr(normalized);
        normalized = cidr?.matcher === matcher ? cidr.value : undefined;
      }
    }
    const conditionError = normalized
      ? ruleConditionError({
          matcher,
          value: normalized,
          ...(noResolve ? { noResolve: true } : {}),
        })
      : undefined;
    if (!normalized || conditionError) {
      diagnostics.push(
        diagnostic(
          'RULE_SOURCE_ENTRY_INVALID',
          'error',
          conditionError ?? 'Rule source entry is invalid or unsupported.',
          {
            location: { sourceId: input.sourceId, line },
          },
        ),
      );
      continue;
    }
    const key = `${matcher}\0${normalized}\0${String(noResolve)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (rules.length >= maxRules) {
      diagnostics.push(
        diagnostic(
          'RULE_SOURCE_LIMIT_EXCEEDED',
          'error',
          `Rule source exceeds ${String(maxRules)} entries.`,
          {
            location: { sourceId: input.sourceId, line },
          },
        ),
      );
      break;
    }
    rules.push({
      id: `${input.sourceId}:${String(rules.length + 1)}`,
      matcher,
      value: normalized,
      ...input.target,
      ...(noResolve ? { noResolve: true } : {}),
    });
  }
  if (input.requireRules && !rules.length)
    diagnostics.push(
      diagnostic(
        'RULE_SOURCE_EMPTY',
        'error',
        '在线规则没有有效条目，未应用更新。',
      ),
    );
  return diagnostics.some(({ severity }) => severity === 'error')
    ? failure(diagnostics)
    : success(rules, diagnostics);
}
