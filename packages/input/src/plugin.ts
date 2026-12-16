import type { CanonicalNode, Result } from '@subweave/domain';

export interface InputDocument {
  readonly sourceId: string;
  readonly content: string;
  readonly mediaType?: string;
  readonly sourceUrl?: string;
}

export interface InputPluginManifest {
  readonly id: string;
  readonly version: string;
  readonly formats: readonly string[];
}

export interface ParsedInput {
  readonly nodes: readonly CanonicalNode[];
  readonly extensions: Readonly<Record<string, unknown>>;
}

export interface InputPlugin {
  readonly manifest: InputPluginManifest;
  supports(document: InputDocument): boolean;
  parse(document: InputDocument): Result<ParsedInput>;
}
