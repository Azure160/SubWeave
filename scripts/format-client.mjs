import { readFile, writeFile } from 'node:fs/promises';
import { format } from 'prettier';

// Mechanical formatting of embedded JS without evaluating or executing it.
for (const path of [
  'apps/control/src/ui.ts',
  'apps/control/src/forms.ts',
  'apps/control/src/workspace-ui.ts',
  'apps/control/src/node-ui.ts',
  'apps/control/src/source-ui.ts',
  'apps/control/src/composer-ui.ts',
]) {
  const source = await readFile(path, 'utf8');
  const pattern =
    /(export const (?:APP_JS|FORMS_JS|WORKSPACE_JS|NODES_JS|SOURCES_JS|COMPOSER_JS) = String.raw`)([\s\S]*?)(`;)/gu;
  let output = source;
  for (const match of source.matchAll(pattern)) {
    const formatted = await format(match[2], {
      parser: 'babel',
      singleQuote: true,
      trailingComma: 'all',
    });
    if (formatted.includes('`') || formatted.includes('${'))
      throw new Error('嵌入脚本不能引入模板插值');
    output = output.replace(match[0], match[1] + '\n' + formatted + match[3]);
  }
  if (process.argv.includes('--check')) {
    if (output !== source)
      throw new Error(
        `${path} 的嵌入脚本需要运行 node scripts/format-client.mjs`,
      );
  } else if (output !== source) await writeFile(path, output);
}
