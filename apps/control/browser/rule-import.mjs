import { parseDocument } from 'yaml';

// Parse pasted documents locally. Only rule strings enter the editor, never nodes or settings.
export function extractRules(text) {
  const source = text.trim();
  if (!source || source.length > 8 * 1024 * 1024)
    throw new Error('请使用非空且不超过 8 MiB 的规则文件。');
  let lines;
  if (
    /^(?:\s*-\s+|\s*[[{]|\s*(?:rules|payload|proxies|proxy-groups)\s*:)/mu.test(
      source,
    )
  ) {
    const doc = parseDocument(source, { uniqueKeys: true, logLevel: 'silent' });
    if (doc.errors.length)
      throw new Error('YAML 解析失败，请检查缩进、引号和重复字段。');
    const data = doc.toJS({ maxAliasCount: 20 });
    lines = Array.isArray(data) ? data : (data?.rules ?? data?.payload);
  } else
    lines = source
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));
  if (
    !Array.isArray(lines) ||
    lines.length > 100000 ||
    !lines.every((x) => typeof x === 'string' && x.trim() && !/[\r\n]/u.test(x))
  )
    throw new Error(
      '需要规则文本或 rules / payload 字符串列表，最多 100000 条。',
    );
  const rows = lines
    .map((s) => s.trim())
    .filter((s) => !/^MATCH\s*,/iu.test(s));
  if (!rows.length) throw new Error('没有可加入的规则。MATCH 需在组外设置。');
  return { rows, skipped: lines.length - rows.length };
}
export function mappedText(rows, target) {
  return rows
    .map((line) => {
      if (!target) return line;
      const f = line.split(',').map((x) => x.trim());
      if (f.length === 3 && f[2] === 'no-resolve') f.splice(2, 0, target);
      else if (f.length >= 2 && f.length <= 4) f[2] = target;
      return f.join(',');
    })
    .join('\n');
}
