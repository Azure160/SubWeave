import { parse } from 'yaml';
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const rows = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(object) : [];
const stable = (value: unknown) => JSON.stringify(value);
const names = (values: readonly string[]) =>
  values.slice(0, 8).join('、') +
  (values.length > 8 ? ` 等 ${String(values.length)} 项` : '');

/** Describe changes without echoing passwords, UUIDs or complete connection records. */
export function subscriptionDiff(
  previous: string | undefined,
  current: string,
  target: string,
): string[] {
  if (previous === undefined) return ['首次生成此格式的在线内容。'];
  if (previous === current)
    return ['输出内容与线上一致；若更新政策变化，仍会保存本次明确确认的政策。'];
  if (target !== 'mihomo') {
    const before = new Set(previous.trim().split(/\r?\n/u).filter(Boolean)),
      after = new Set(current.trim().split(/\r?\n/u).filter(Boolean));
    if (
      before.size === after.size &&
      [...before].every((item) => after.has(item)) &&
      stable([...before]) !== stable([...after])
    )
      return ['节点链接顺序已调整。'];
    return [
      `节点链接新增 ${String([...after].filter((item) => !before.has(item)).length)} 条，移除 ${String([...before].filter((item) => !after.has(item)).length)} 条；不展示凭据差异。`,
    ];
  }
  let before: unknown, after: unknown;
  try {
    before = parse(previous, { uniqueKeys: true, maxAliasCount: 20 });
    after = parse(current, { uniqueKeys: true, maxAliasCount: 20 });
  } catch {
    return ['已有输出格式不同，请查看当前完整配置后确认。'];
  }
  if (!object(before) || !object(after))
    return ['配置内容发生变化，请查看当前完整配置。'];
  const changes: string[] = [];
  for (const [key, label] of [
    ['proxies', '节点'],
    ['proxy-groups', '策略组'],
  ] as const) {
    const old = new Map(
        rows(before[key]).map((item) => [String(item.name), item]),
      ),
      next = new Map(rows(after[key]).map((item) => [String(item.name), item]));
    const added = [...next.keys()].filter((name) => !old.has(name)),
      removed = [...old.keys()].filter((name) => !next.has(name)),
      changed = [...next.keys()].filter(
        (name) =>
          old.has(name) && stable(old.get(name)) !== stable(next.get(name)),
      );
    if (added.length) changes.push(`${label}新增：${names(added)}。`);
    if (
      key === 'proxies' &&
      stable([...old.keys()].filter((id) => next.has(id))) !==
        stable([...next.keys()].filter((id) => old.has(id)))
    )
      changes.push('节点顺序已调整。');
    if (removed.length) changes.push(`${label}移除：${names(removed)}。`);
    if (changed.length)
      changes.push(
        `${label}${key === 'proxies' ? '参数或名称' : '成员或参数'}变化：${names(changed)}。`,
      );
  }
  if (stable(before.rules) !== stable(after.rules)) {
    const previousRules = Array.isArray(before.rules) ? before.rules : [],
      currentRules = Array.isArray(after.rules) ? after.rules : [];
    const previousSet = new Set(previousRules),
      currentSet = new Set(currentRules);
    changes.push(
      `路由新增 ${String(currentRules.filter((rule) => !previousSet.has(rule)).length)} 条，移除 ${String(previousRules.filter((rule) => !currentSet.has(rule)).length)} 条；规则内容或顺序改变，请核对最终顺序。`,
    );
  }
  const ignored = new Set(['proxies', 'proxy-groups', 'rules']);
  const keys = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].filter(
    (key) => !ignored.has(key) && stable(before[key]) !== stable(after[key]),
  );
  if (keys.length) changes.push(`客户端设置变化：${names(keys)}。`);
  return changes.length ? changes : ['输出文本有变化，请查看完整配置。'];
}
