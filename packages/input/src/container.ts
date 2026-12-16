import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import { decodeBase64 } from './base64.js';
import { parseClashYaml } from './clash.js';
import type { InputDocument, InputPlugin, ParsedInput } from './plugin.js';
import { parseUriList } from './uri.js';

const URI_PREFIX =
  /^(?:http|https|hy2|hysteria|hysteria2|socks5|ss|ssr|trojan|tuic|vless|vmess|wireguard):\/\//m;

export const clashInputPlugin: InputPlugin = {
  manifest: {
    id: 'subweave.input.clash-yaml',
    version: '0.2.0-dev',
    formats: ['application/yaml', 'text/yaml', 'clash'],
  },
  supports(document) {
    return /(?:^|\n)\s*proxies\s*:/.test(document.content);
  },
  parse(document) {
    return parseClashYaml(document.content, document.sourceId);
  },
};

export const uriListInputPlugin: InputPlugin = {
  manifest: {
    id: 'subweave.input.share-uri-list',
    version: '0.2.0-dev',
    formats: ['text/plain', 'uri-list'],
  },
  supports(document) {
    return URI_PREFIX.test(document.content);
  },
  parse(document) {
    const parsed = parseUriList(document.content, document.sourceId);
    return parsed.ok
      ? success({ nodes: parsed.value, extensions: {} }, parsed.diagnostics)
      : parsed;
  },
};

export const defaultInputPlugins = [
  clashInputPlugin,
  uriListInputPlugin,
] as const;

function parseWithPlugins(
  document: InputDocument,
  plugins: readonly InputPlugin[],
): Result<ParsedInput> | undefined {
  const plugin = plugins.find((candidate) => candidate.supports(document));
  return plugin?.parse(document);
}

export function parseInputDocument(
  document: InputDocument,
  plugins: readonly InputPlugin[] = defaultInputPlugins,
): Result<ParsedInput> {
  if (
    document.content
      .split(/\r?\n/u)
      .every((line) => !line.trim() || line.trim().startsWith('#'))
  )
    return success({ nodes: [], extensions: {} }, [
      diagnostic('INPUT_EMPTY', 'info', 'Source contains no nodes.', {
        location: { sourceId: document.sourceId },
      }),
    ]);
  const direct = parseWithPlugins(document, plugins);
  if (direct) return direct;

  const decoded = decodeBase64(document.content);
  if (decoded) {
    const decodedResult = parseWithPlugins(
      { ...document, content: decoded },
      plugins,
    );
    if (decodedResult) {
      const notice: Diagnostic = diagnostic(
        'INPUT_BASE64_CONTAINER',
        'info',
        'Decoded a Base64 subscription container.',
        { location: { sourceId: document.sourceId } },
      );
      return decodedResult.ok
        ? success(decodedResult.value, [notice, ...decodedResult.diagnostics])
        : failure([notice, ...decodedResult.diagnostics]);
    }
  }

  return failure([
    diagnostic(
      'INPUT_FORMAT_UNSUPPORTED',
      'error',
      'No input plugin recognized this document.',
      {
        location: { sourceId: document.sourceId },
      },
    ),
  ]);
}
