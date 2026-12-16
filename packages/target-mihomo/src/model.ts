import type {
  CanonicalNode,
  CapabilitySupport,
  NodeProtocol,
} from '@subweave/domain';

export interface MihomoTargetManifest {
  readonly id: 'subweave.target.mihomo';
  readonly version: string;
  readonly aliases: readonly ['mihomo', 'clash-meta', 'clash'];
  readonly mediaType: 'application/yaml';
  readonly extension: 'yaml';
  readonly capabilities: Readonly<Record<NodeProtocol, CapabilitySupport>>;
}

export type MihomoGroupType =
  | 'select'
  | 'url-test'
  | 'fallback'
  | 'load-balance';

export interface MihomoPolicyGroup {
  readonly id: string;
  readonly name: string;
  readonly type: MihomoGroupType;
  readonly nodeIds?: readonly string[];
  readonly sourceIds?: readonly string[];
  readonly nameContains?: string;
  /** Stable order of explicit members; newly assigned nodes are appended. */
  readonly memberOrder?: readonly string[];
  readonly groupIds?: readonly string[];
  readonly builtIns?: readonly ('DIRECT' | 'REJECT' | 'REJECT-DROP' | 'PASS')[];
  readonly emptyFallback?: 'DIRECT' | 'REJECT' | 'COMPATIBLE';
  readonly url?: string;
  readonly interval?: number;
  readonly tolerance?: number;
  readonly strategy?: 'consistent-hashing' | 'round-robin' | 'sticky-sessions';
}

export type MihomoRuleMatcher =
  | 'DOMAIN'
  | 'DOMAIN-SUFFIX'
  | 'DOMAIN-KEYWORD'
  | 'GEOSITE'
  | 'IP-CIDR'
  | 'IP-CIDR6'
  | 'GEOIP'
  | 'PROCESS-NAME'
  | 'NETWORK'
  | 'RULE-SET';

export interface MihomoTrafficRule {
  readonly id: string;
  readonly matcher: MihomoRuleMatcher | 'MATCH';
  readonly value?: string;
  readonly targetGroupId?: string;
  readonly targetBuiltIn?: 'DIRECT' | 'REJECT' | 'REJECT-DROP' | 'PASS';
  readonly noResolve?: boolean;
}

export interface MihomoRenderInput {
  readonly nodes: readonly CanonicalNode[];
  readonly outputNames?: Readonly<Record<string, string>>;
  readonly groups: readonly MihomoPolicyGroup[];
  readonly rules: readonly MihomoTrafficRule[];
  readonly settings?: Readonly<Record<string, unknown>>;
}

export interface MihomoArtifact {
  readonly mediaType: 'application/yaml';
  readonly extension: 'yaml';
  readonly content: string;
  readonly config: Readonly<Record<string, unknown>>;
  readonly validation: 'structural-validated';
}
