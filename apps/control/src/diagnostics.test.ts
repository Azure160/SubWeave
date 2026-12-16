import { expect, it } from 'vitest';
import { uniqueDiagnostics } from './diagnostics.js';
it('deduplicates repeated render diagnostics while retaining different sources and fields', () => {
  const first = {
    code: 'FIELD',
    severity: 'warning' as const,
    message: '字段未映射',
    metadata: { nodeId: 'a', fields: 'one' },
  };
  const second = { ...first, metadata: { nodeId: 'b', fields: 'one' } };
  expect(uniqueDiagnostics([first, { ...first }, second])).toEqual([
    first,
    second,
  ]);
});
