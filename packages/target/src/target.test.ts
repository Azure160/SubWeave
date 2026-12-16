import { describe, expect, it } from 'vitest';

import { success } from '@subweave/domain';

import { TargetRegistry, type TargetPlugin } from './target.js';

describe('TargetRegistry', () => {
  it('resolves canonical IDs and URL-friendly aliases', () => {
    const plugin: TargetPlugin<
      { value: string },
      {
        mediaType: string;
        extension: string;
        content: string;
        validation: string;
      }
    > = {
      manifest: {
        id: 'example.target',
        version: '1.0.0',
        aliases: ['Example'],
        mediaType: 'text/plain',
        extension: 'txt',
        capabilities: {
          anytls: 'unsupported',
          http: 'unsupported',
          hysteria: 'unsupported',
          hysteria2: 'unsupported',
          shadowsocks: 'unsupported',
          shadowsocksr: 'unsupported',
          socks5: 'unsupported',
          trojan: 'unsupported',
          tuic: 'unsupported',
          vless: 'unsupported',
          vmess: 'unsupported',
          wireguard: 'unsupported',
        },
      },
      render: ({ value }) =>
        success({
          mediaType: 'text/plain',
          extension: 'txt',
          content: value,
          validation: 'tested',
        }),
    };
    const registry = new TargetRegistry();
    registry.register(plugin);
    expect(registry.resolve('example')).toBeDefined();
    expect(registry.resolve('EXAMPLE.TARGET')).toBeDefined();
    expect(registry.manifests()).toHaveLength(1);
  });

  it('rejects colliding aliases', () => {
    const manifest = {
      id: 'one',
      version: '1',
      aliases: ['same'],
      mediaType: 'text/plain',
      extension: 'txt',
      capabilities: {
        anytls: 'unsupported',
        http: 'unsupported',
        hysteria: 'unsupported',
        hysteria2: 'unsupported',
        shadowsocks: 'unsupported',
        shadowsocksr: 'unsupported',
        socks5: 'unsupported',
        trojan: 'unsupported',
        tuic: 'unsupported',
        vless: 'unsupported',
        vmess: 'unsupported',
        wireguard: 'unsupported',
      },
    } as const;
    const registry = new TargetRegistry();
    registry.register({
      manifest,
      render: () =>
        success({
          mediaType: 'text/plain',
          extension: 'txt',
          content: '',
          validation: 'test',
        }),
    });
    expect(() =>
      registry.register({
        manifest: { ...manifest, id: 'two' },
        render: () =>
          success({
            mediaType: 'text/plain',
            extension: 'txt',
            content: '',
            validation: 'test',
          }),
      }),
    ).toThrow('Duplicate target plugin name');
  });
});
