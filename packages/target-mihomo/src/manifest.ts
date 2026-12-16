import type { MihomoTargetManifest } from './model.js';
import type { TargetPlugin } from '@subweave/target';
import { renderMihomo } from './render.js';
import type { MihomoArtifact, MihomoRenderInput } from './model.js';

export const MIHOMO_TARGET_MANIFEST: MihomoTargetManifest = {
  id: 'subweave.target.mihomo',
  version: '0.2.0-dev',
  aliases: ['mihomo', 'clash-meta', 'clash'],
  mediaType: 'application/yaml',
  extension: 'yaml',
  capabilities: {
    anytls: 'partial',
    http: 'full',
    hysteria: 'full',
    hysteria2: 'full',
    shadowsocks: 'full',
    shadowsocksr: 'full',
    socks5: 'full',
    trojan: 'full',
    tuic: 'full',
    vless: 'partial',
    vmess: 'partial',
    wireguard: 'full',
  },
};

export const MIHOMO_TARGET_PLUGIN: TargetPlugin<
  MihomoRenderInput,
  MihomoArtifact
> = {
  manifest: MIHOMO_TARGET_MANIFEST,
  render: renderMihomo,
};
