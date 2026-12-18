import { open, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

import type { CompileProjectInput } from '@subweave/application';
import { resolveProfile } from '@subweave/compiler';
import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import { parseInputDocument } from '@subweave/input';
import { parseRuleSource } from '@subweave/rules';
import type { SourceSnapshot } from '@subweave/source';
import { parse } from 'yaml';

import {
  projectDocumentSchema,
  type ProjectDocument,
  type ProjectRemoteRuleSource,
  type ProjectRemoteSource,
  type ProjectSource,
} from './schema.js';

import { MAX_PROJECT_BYTES } from './limits.js';
const MAX_SOURCE_BYTES = 16 * 1024 * 1024;

export interface LoadedProject {
  readonly document: ProjectDocument;
  readonly compileInput: Omit<CompileProjectInput, 'profileId'>;
  readonly inputBytes: readonly Uint8Array[];
}

export interface RemoteProjectSource {
  readonly source: CompileProjectInput['sources'][number];
  readonly snapshot: SourceSnapshot;
}

export interface RemoteProjectRuleSource {
  readonly source: NonNullable<
    CompileProjectInput['trafficRuleSources']
  >[number];
  readonly snapshot: SourceSnapshot;
}

export interface LoadLocalProjectOptions {
  /** Replay only the external inputs of an already approved publication. */
  readonly frozenInputs?: Pick<
    LoadedProject['compileInput'],
    'sources' | 'trafficRuleSources'
  >;
  readonly projectContent?: string;
  readonly profileId?: string;
  readonly loadRemoteSource?: (
    source: ProjectRemoteSource,
  ) => Promise<Result<RemoteProjectSource>>;
  readonly loadRemoteRuleSource?: (
    source: ProjectRemoteRuleSource,
  ) => Promise<Result<RemoteProjectRuleSource>>;
}

async function readLimited(path: string, maximum: number): Promise<Uint8Array> {
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > maximum)
      throw new Error('source is not a regular file or exceeds size limit');
    const chunks: Buffer[] = [];
    let size = 0;
    while (size <= maximum) {
      const buffer = Buffer.alloc(Math.min(64 * 1024, maximum + 1 - size));
      const { bytesRead } = await handle.read(
        buffer,
        0,
        buffer.byteLength,
        null,
      );
      if (bytesRead === 0) break;
      chunks.push(buffer.subarray(0, bytesRead));
      size += bytesRead;
    }
    if (size > maximum) throw new Error('file exceeds size limit');
    return Buffer.concat(chunks, size);
  } finally {
    await handle.close();
  }
}

async function containedFile(root: string, candidate: string): Promise<string> {
  if (isAbsolute(candidate)) throw new Error('absolute paths are not allowed');
  const path = await realpath(resolve(root, candidate));
  const rel = relative(root, path);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel))
    throw new Error('path escapes the project directory');
  return path;
}

export async function readProjectNodeSource(
  projectPath: string,
  source: Exclude<ProjectSource, { type: 'url' }>,
): Promise<string> {
  if (source.type === 'inline') return source.content;
  const root = await realpath(dirname(resolve(projectPath)));
  return new TextDecoder('utf-8', { fatal: true }).decode(
    await readLimited(await containedFile(root, source.file), MAX_SOURCE_BYTES),
  );
}

/** Authenticated management metadata only, using the same path boundary as compilation. */
export async function readLocalSourceCatalog(
  projectPath: string,
  source: ProjectSource,
) {
  if (source.type === 'url') return null;
  try {
    const content = await readProjectNodeSource(projectPath, source);
    const parsed = parseInputDocument({ sourceId: source.id, content });
    return parsed.ok
      ? parsed.value.nodes.map((node) => ({
          id: node.id,
          sourceId: node.sourceId,
          name: node.displayName,
          protocol: node.protocol,
          key: node.sourceNodeKey,
          server: node.server,
          port: node.port,
        }))
      : null;
  } catch {
    return null;
  }
}

function schemaDiagnostics(error: {
  issues: readonly { path: PropertyKey[]; message: string }[];
}): Diagnostic[] {
  return error.issues.map((issue) =>
    diagnostic('PROJECT_SCHEMA_INVALID', 'error', issue.message, {
      metadata: { path: issue.path.map(String).join('.') },
    }),
  );
}

export async function loadLocalProject(
  projectPath: string,
  options: LoadLocalProjectOptions = {},
): Promise<Result<LoadedProject>> {
  let root: string;
  let bytes: Uint8Array;
  try {
    const canonicalProject = await realpath(resolve(projectPath));
    root = await realpath(dirname(canonicalProject));
    bytes =
      options.projectContent === undefined
        ? await readLimited(canonicalProject, MAX_PROJECT_BYTES)
        : new TextEncoder().encode(options.projectContent);
    if (bytes.byteLength > MAX_PROJECT_BYTES)
      throw new Error('Project exceeds size limit');
  } catch (error) {
    return failure([
      diagnostic(
        'PROJECT_READ_FAILED',
        'error',
        'Unable to read the project file.',
        {
          metadata: {
            reason: error instanceof Error ? error.message : 'unknown',
          },
        },
      ),
    ]);
  }

  let raw: unknown;
  try {
    raw = parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), {
      maxAliasCount: 20,
      uniqueKeys: true,
      prettyErrors: false,
    });
  } catch (error) {
    return failure([
      diagnostic('PROJECT_YAML_INVALID', 'error', 'Project YAML is invalid.', {
        metadata: {
          reason: error instanceof Error ? error.message : 'unknown',
        },
      }),
    ]);
  }
  const validated = projectDocumentSchema.safeParse(raw);
  if (!validated.success) return failure(schemaDiagnostics(validated.error));

  const diagnostics: Diagnostic[] = [];
  const selectedProfile = resolveProfile(
    options.profileId ?? validated.data.defaultProfile,
    validated.data.profiles as CompileProjectInput['profiles'],
    validated.data.routingPlans,
  );
  if (!selectedProfile.ok) return selectedProfile;
  const selectedSources = new Set(
    selectedProfile.value.sourceIds.filter(
      (id) =>
        !selectedProfile.value.nodeSelection?.sourceIds ||
        selectedProfile.value.nodeSelection.sourceIds.includes(id),
    ),
  );
  const outputFormats =
    validated.data.profiles.find(
      (item) =>
        item.id === (options.profileId ?? validated.data.defaultProfile),
    )?.outputs ?? validated.data.outputs;
  const nodeOnly = outputFormats.every((target) => target === 'uri');
  const selectedRules = new Set(
    nodeOnly
      ? []
      : [
          ...selectedProfile.value.trafficRuleSourceIds,
          ...validated.data.trafficRuleGroups
            .filter(
              (group) =>
                group.enabled &&
                selectedProfile.value.trafficRuleGroupIds.includes(group.id),
            )
            .flatMap((group) => group.sourceIds),
        ],
  );
  const sources = [];
  const inputBytes: Uint8Array[] = [bytes];
  for (const declaration of validated.data.sources) {
    if (!selectedSources.has(declaration.id)) continue;
    if (options.frozenInputs && declaration.type !== 'inline') {
      const frozen = options.frozenInputs.sources.find(
        (item) => item.source.id === declaration.id,
      );
      if (!frozen) throw new Error('Missing approved node snapshot');
      sources.push(frozen);
      inputBytes.push(new TextEncoder().encode(JSON.stringify(frozen)));
      continue;
    }
    if (declaration.type === 'url') {
      if (!options.loadRemoteSource) {
        diagnostics.push(
          diagnostic(
            'PROJECT_REMOTE_SOURCE_UNAVAILABLE',
            'error',
            `No remote source loader is configured for ${declaration.id}.`,
            { metadata: { sourceId: declaration.id } },
          ),
        );
        continue;
      }
      const remote = await options.loadRemoteSource(declaration);
      diagnostics.push(...remote.diagnostics);
      if (!remote.ok) continue;
      sources.push(remote.value.source);
      inputBytes.push(new TextEncoder().encode(remote.value.snapshot.content));
      continue;
    }
    try {
      const sourceBytes =
        declaration.type === 'inline'
          ? new TextEncoder().encode(declaration.content)
          : await readLimited(
              await containedFile(root, declaration.file),
              MAX_SOURCE_BYTES,
            );
      inputBytes.push(sourceBytes);
      const parsed = parseInputDocument({
        sourceId: declaration.id,
        content: new TextDecoder('utf-8', { fatal: true }).decode(sourceBytes),
      });
      diagnostics.push(...parsed.diagnostics);
      if (!parsed.ok) continue;
      sources.push({
        source: {
          id: declaration.id,
          name: declaration.name,
          priority: declaration.priority,
        },
        nodes: parsed.value.nodes,
      });
    } catch (error) {
      diagnostics.push(
        diagnostic(
          'PROJECT_SOURCE_READ_FAILED',
          'error',
          `Unable to read source: ${declaration.id}`,
          {
            metadata: {
              sourceId: declaration.id,
              reason: error instanceof Error ? error.message : 'unknown',
            },
          },
        ),
      );
    }
  }
  const trafficRuleSources: NonNullable<
    CompileProjectInput['trafficRuleSources']
  >[number][] = [];
  for (const declaration of validated.data.trafficRuleSources) {
    if (!selectedRules.has(declaration.id)) continue;
    if (options.frozenInputs) {
      const frozen = options.frozenInputs.trafficRuleSources?.find(
        (item) => item.id === declaration.id,
      );
      if (!frozen) throw new Error('Missing approved rule snapshot');
      trafficRuleSources.push(frozen);
      inputBytes.push(new TextEncoder().encode(JSON.stringify(frozen)));
      continue;
    }
    if (declaration.type === 'url') {
      if (!options.loadRemoteRuleSource) {
        diagnostics.push(
          diagnostic(
            'PROJECT_REMOTE_RULE_SOURCE_UNAVAILABLE',
            'error',
            `No remote rule source loader is configured for ${declaration.id}.`,
            { metadata: { sourceId: declaration.id } },
          ),
        );
        continue;
      }
      const remote = await options.loadRemoteRuleSource(declaration);
      diagnostics.push(...remote.diagnostics);
      if (!remote.ok) continue;
      trafficRuleSources.push(remote.value.source);
      inputBytes.push(new TextEncoder().encode(remote.value.snapshot.content));
      continue;
    }
    try {
      const path = await containedFile(root, declaration.file);
      const ruleBytes = await readLimited(path, MAX_SOURCE_BYTES);
      inputBytes.push(ruleBytes);
      const target = declaration.targetGroupId
        ? { targetGroupId: declaration.targetGroupId }
        : declaration.targetBuiltIn
          ? { targetBuiltIn: declaration.targetBuiltIn }
          : undefined;
      if (!target) throw new Error('rule source target is missing');
      const parsed = parseRuleSource({
        sourceId: declaration.id,
        content: new TextDecoder('utf-8', { fatal: true }).decode(ruleBytes),
        format: declaration.format,
        target,
        ...(declaration.noResolve !== undefined
          ? { noResolve: declaration.noResolve }
          : {}),
      });
      diagnostics.push(...parsed.diagnostics);
      if (parsed.ok)
        trafficRuleSources.push({ id: declaration.id, rules: parsed.value });
    } catch (error) {
      diagnostics.push(
        diagnostic(
          'PROJECT_RULE_SOURCE_READ_FAILED',
          'error',
          `Unable to read rule source: ${declaration.id}`,
          {
            metadata: {
              sourceId: declaration.id,
              reason: error instanceof Error ? error.message : 'unknown',
            },
          },
        ),
      );
    }
  }
  if (diagnostics.some(({ severity }) => severity === 'error'))
    return failure(diagnostics);
  return success(
    {
      document: validated.data,
      inputBytes,
      compileInput: {
        ...(nodeOnly ? { nodeOnly: true } : {}),
        sources: sources.map((item) => {
          const declaration = validated.data.sources.find(
            (source) => source.id === item.source.id,
          );
          if (!declaration) throw new Error('source declaration missing');
          return {
            ...item,
            source: {
              ...item.source,
              ...(declaration.type === 'url' &&
              declaration.conflictPolicy !== undefined
                ? { conflictPolicy: declaration.conflictPolicy }
                : {}),
              ...(declaration.namePrefix !== undefined
                ? { namePrefix: declaration.namePrefix }
                : {}),
              ...(declaration.nodeNames
                ? { nodeNames: declaration.nodeNames }
                : {}),
              ...(declaration.type === 'inline' && declaration.nodeSortKeys
                ? { nodeSortKeys: declaration.nodeSortKeys }
                : {}),
              ...(declaration.nodeTags
                ? { nodeTags: declaration.nodeTags }
                : {}),
              ...(declaration.disabledNodeIds
                ? { disabledNodeIds: declaration.disabledNodeIds }
                : {}),
            },
          };
        }),
        profiles: validated.data.profiles as CompileProjectInput['profiles'],
        assignmentRules: validated.data
          .assignmentRules as CompileProjectInput['assignmentRules'],
        policyGroups: validated.data
          .policyGroups as CompileProjectInput['policyGroups'],
        policyGroupOverrides: Object.fromEntries(
          validated.data.profiles
            .filter((profile) => profile.policyGroupOverrides)
            .map((profile) => [profile.id, profile.policyGroupOverrides]),
        ) as NonNullable<CompileProjectInput['policyGroupOverrides']>,
        trafficRules: validated.data
          .trafficRules as CompileProjectInput['trafficRules'],
        trafficRuleSources,
        routingPlans: validated.data.routingPlans,
        trafficRuleGroups: validated.data.trafficRuleGroups as NonNullable<
          CompileProjectInput['trafficRuleGroups']
        >,
        ...(validated.data.merge
          ? {
              merge: validated.data.merge as NonNullable<
                CompileProjectInput['merge']
              >,
            }
          : {}),
      },
    },
    diagnostics,
  );
}
