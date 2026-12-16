import { TargetRegistry } from '@subweave/target';
import { MIHOMO_TARGET_PLUGIN } from '@subweave/target-mihomo';
import { URI_TARGET_PLUGIN } from '@subweave/target-uri';

export const outputTargets = new TargetRegistry();
outputTargets.register(MIHOMO_TARGET_PLUGIN);
outputTargets.register(URI_TARGET_PLUGIN);

export function outputTargetKey(name: string): string | undefined {
  const plugin = outputTargets.resolve(name.replace(/\.(?:ya?ml|txt)$/u, ''));
  return plugin?.manifest.aliases[0];
}
