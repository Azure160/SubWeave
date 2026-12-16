import { createHash } from 'node:crypto';
import {
  listUpstreamRuleTargets,
  parseRuleSource,
  type RuleTarget,
} from '@subweave/rules';
import { projectDocumentSchema } from './schema.js';

export function inspectOnlineRules(
  content: string,
  format: string,
  upstreamTargets: string[],
  target: RuleTarget,
) {
  const declaration =
    projectDocumentSchema.shape.trafficRuleSources.unwrap().element;
  const categories =
    format === 'clash-config' ? listUpstreamRuleTargets(content) : [];
  if (format === 'clash-config' && !upstreamTargets.length)
    return { categories, rules: [], digest: '', diagnostics: [] };
  const validated = declaration.parse({
    id: 'preview',
    type: 'url',
    url: 'https://example.invalid/',
    format,
    ...target,
    ...(upstreamTargets.length ? { upstreamTargets } : {}),
    requireRules: true,
  });
  const result = parseRuleSource({
    sourceId: 'preview',
    format: validated.format,
    content,
    target,
    upstreamTargets,
    requireRules: true,
  });
  if (!result.ok)
    throw new Error(
      result.diagnostics
        .slice(0, 5)
        .map(
          (d) =>
            `${d.location?.line ? `第 ${String(d.location.line)} 条：` : ''}${d.code === 'RULE_SOURCE_ENTRY_INVALID' ? '无效或尚未支持的规则' : d.message}`,
        )
        .join('；'),
    );
  const rules = result.value;
  const digest = createHash('sha256')
    .update(JSON.stringify([format, upstreamTargets, rules]))
    .digest('hex');
  return { categories, rules, digest, diagnostics: result.diagnostics };
}
