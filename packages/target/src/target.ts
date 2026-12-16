import type { CapabilitySupport, NodeProtocol, Result } from '@subweave/domain';

export interface TargetManifest {
  readonly id: string;
  readonly version: string;
  readonly aliases: readonly string[];
  readonly mediaType: string;
  readonly extension: string;
  readonly capabilities: Readonly<Record<NodeProtocol, CapabilitySupport>>;
}

export interface TargetArtifact {
  readonly mediaType: string;
  readonly extension: string;
  readonly content: string;
  readonly validation: string;
}

export interface TargetPlugin<TInput, TArtifact extends TargetArtifact> {
  readonly manifest: TargetManifest;
  render(input: TInput): Result<TArtifact>;
}

export class TargetRegistry {
  readonly #plugins = new Map<string, TargetPlugin<unknown, TargetArtifact>>();

  register<TInput, TArtifact extends TargetArtifact>(
    plugin: TargetPlugin<TInput, TArtifact>,
  ): void {
    const erased: TargetPlugin<unknown, TargetArtifact> = {
      manifest: plugin.manifest,
      render: (input) => plugin.render(input as TInput),
    };
    const names = [plugin.manifest.id, ...plugin.manifest.aliases];
    for (const name of names) {
      const normalized = name.toLowerCase();
      if (this.#plugins.has(normalized))
        throw new Error(`Duplicate target plugin name: ${name}`);
      this.#plugins.set(normalized, erased);
    }
  }

  resolve(name: string): TargetPlugin<unknown, TargetArtifact> | undefined {
    return this.#plugins.get(name.toLowerCase());
  }

  manifests(): readonly TargetManifest[] {
    return [
      ...new Map(
        [...this.#plugins.values()].map((plugin) => [
          plugin.manifest.id,
          plugin.manifest,
        ]),
      ).values(),
    ].sort((left, right) => left.id.localeCompare(right.id, 'en'));
  }
}
