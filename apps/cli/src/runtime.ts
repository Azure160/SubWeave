import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { chmod, cp, mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import {
  compileProject,
  outputTargets,
  type CompiledProject,
} from '@subweave/application';
import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';
import { createDistributionBundle } from '@subweave/distribution-bundle';
import {
  defaultInputPlugins,
  fetchSubscription,
  nodeDnsResolver,
  NodeSafeHttpTransport,
} from '@subweave/input';
import {
  loadLocalProject,
  updateLocalNode,
  nodeCatalog,
  isProxyRecord,
  type ProjectDocument,
  profilePublicationId,
  projectDocumentSchema,
  type LoadedProject,
} from '@subweave/project';
import {
  createDistributionToken,
  opaqueSubscriptionPath,
  type DistributionTokenRecord,
  publishRelease,
  tokenPrefix,
  type CreatedDistributionToken,
  type PublishResult,
} from '@subweave/release';
import { parseRuleSource } from '@subweave/rules';
import { refreshRemoteSource } from '@subweave/source';
import {
  EncryptedSqliteSourceSnapshotStore,
  FilesystemArtifactStore,
  SqliteReleaseStore,
} from '@subweave/storage-local';
import { parse, stringify } from 'yaml';

export const COMPILER_VERSION = '0.2.0-dev';

export interface LocalRuntime {
  readonly root: string;
  readonly artifacts: FilesystemArtifactStore;
  readonly database: SqliteReleaseStore;
  readonly snapshots: EncryptedSqliteSourceSnapshotStore;
  readonly pepper: Uint8Array;
}

export function inputManifestHash(inputs: readonly Uint8Array[]): string {
  const hash = createHash('sha256');
  for (const bytes of inputs) {
    hash.update(String(bytes.byteLength));
    hash.update(new Uint8Array([0]));
    hash.update(bytes);
  }
  return hash.digest('hex');
}

async function loadPepper(root: string): Promise<Uint8Array> {
  const configured = process.env.SUBWEAVE_TOKEN_PEPPER;
  if (configured) {
    const bytes = Buffer.from(configured, 'base64url');
    if (bytes.byteLength < 32)
      throw new Error(
        'SUBWEAVE_TOKEN_PEPPER must decode to at least 32 bytes.',
      );
    return bytes;
  }
  const path = join(root, 'token.pepper');
  try {
    const handle = await open(path, 'wx', 0o600);
    try {
      const bytes = randomBytes(32);
      await handle.writeFile(bytes);
      await handle.sync();
      return bytes;
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
      throw error;
  }
  // Another control/data-plane process may have created the file but not yet
  // completed its write. Retry briefly instead of treating that safe startup
  // race as permanent corruption.
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const bytes = await readFile(path);
    if (bytes.byteLength >= 32) return bytes;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 20));
  }
  throw new Error('Stored token pepper is invalid.');
}

export async function openLocalRuntime(
  dataDirectory: string,
): Promise<LocalRuntime> {
  const root = resolve(dataDirectory);
  await mkdir(root, { recursive: true, mode: 0o700 });
  await chmod(root, 0o700).catch(() => undefined);
  const pepper = await loadPepper(root);
  return {
    root,
    pepper,
    artifacts: new FilesystemArtifactStore('local', join(root, 'artifacts')),
    database: new SqliteReleaseStore(join(root, 'subweave.sqlite')),
    snapshots: new EncryptedSqliteSourceSnapshotStore(
      join(root, 'subweave.sqlite'),
      pepper,
    ),
  };
}

export async function compileLocalProject(
  projectPath: string,
  profileId?: string,
  dataDirectory = '.subweave',
  projectContent?: string,
): Promise<
  Result<{ readonly loaded: LoadedProject; readonly compiled: CompiledProject }>
> {
  const runtime = await openLocalRuntime(dataDirectory);
  const checkedRuleSnapshots: Parameters<typeof runtime.snapshots.put>[0][] =
    [];
  try {
    const loaded = await loadLocalProject(projectPath, {
      ...(projectContent === undefined ? {} : { projectContent }),
      ...(profileId ? { profileId } : {}),
      loadRemoteSource: async (definition) => {
        const refreshed = await refreshRemoteSource(
          {
            id: definition.id,
            name: definition.name,
            priority: definition.priority,
            url: definition.url,
            ...(definition.metered !== undefined
              ? { metered: definition.metered }
              : {}),
            ...(definition.staleIfErrorSeconds !== undefined
              ? { staleIfErrorSeconds: definition.staleIfErrorSeconds }
              : {}),
            ...(definition.quotaGuard
              ? {
                  quotaGuard: {
                    action: definition.quotaGuard.action,
                    ...(definition.quotaGuard.warnUsedBasisPoints !== undefined
                      ? {
                          warnUsedBasisPoints:
                            definition.quotaGuard.warnUsedBasisPoints,
                        }
                      : {}),
                    ...(definition.quotaGuard.maxUsedBasisPoints !== undefined
                      ? {
                          maxUsedBasisPoints:
                            definition.quotaGuard.maxUsedBasisPoints,
                        }
                      : {}),
                    ...(definition.quotaGuard.minRemainingBytes !== undefined
                      ? {
                          minRemainingBytes:
                            definition.quotaGuard.minRemainingBytes,
                        }
                      : {}),
                    ...(definition.quotaGuard.minValiditySeconds !== undefined
                      ? {
                          minValiditySeconds:
                            definition.quotaGuard.minValiditySeconds,
                        }
                      : {}),
                  },
                }
              : {}),
          },
          {
            store: runtime.snapshots,
            now: new Date().toISOString(),
            fetch: {
              resolver: nodeDnsResolver,
              transport: new NodeSafeHttpTransport(),
            },
          },
        );
        if (!refreshed.ok) return refreshed;
        return {
          ok: true,
          value: {
            source: refreshed.value.source,
            snapshot: refreshed.value.snapshot,
          },
          diagnostics: refreshed.diagnostics,
        };
      },
      loadRemoteRuleSource: async (definition) => {
        const cacheId = definition.requireRules
          ? `rule:${definition.id}:${createHash('sha256').update(JSON.stringify(definition)).digest('hex')}`
          : `rule:${definition.id}`;
        const stored = await runtime.snapshots.getLatest(cacheId);
        const previous =
          stored && (stored.requestedUrl ?? stored.finalUrl) === definition.url
            ? stored
            : undefined;
        const fetched = await fetchSubscription(definition.id, definition.url, {
          resolver: nodeDnsResolver,
          transport: new NodeSafeHttpTransport(),
          ...(previous?.etag || previous?.lastModified
            ? {
                conditional: {
                  ...(previous.etag ? { etag: previous.etag } : {}),
                  ...(previous.lastModified
                    ? { lastModified: previous.lastModified }
                    : {}),
                },
              }
            : {}),
        });
        const now = new Date().toISOString();
        const staleSeconds = definition.staleIfErrorSeconds ?? 604_800;
        const staleAllowed =
          previous &&
          Date.parse(now) >= Date.parse(previous.fetchedAt) &&
          Date.parse(now) - Date.parse(previous.fetchedAt) <=
            staleSeconds * 1000;
        const candidate = fetched.ok
          ? fetched.value.notModified
            ? previous
              ? { ...previous, fetchedAt: now }
              : undefined
            : {
                id: createHash('sha256')
                  .update(`${cacheId}\0${now}\0${fetched.value.content}`)
                  .digest('hex'),
                sourceId: cacheId,
                fetchedAt: now,
                finalUrl: fetched.value.finalUrl,
                requestedUrl: definition.url,
                contentHash: createHash('sha256')
                  .update(fetched.value.content)
                  .digest('hex'),
                content: fetched.value.content,
                ...(fetched.value.mediaType
                  ? { mediaType: fetched.value.mediaType }
                  : {}),
                ...(fetched.value.etag ? { etag: fetched.value.etag } : {}),
                ...(fetched.value.lastModified
                  ? { lastModified: fetched.value.lastModified }
                  : {}),
              }
          : staleAllowed
            ? previous
            : undefined;
        if (!candidate)
          return failure(
            fetched.ok
              ? [
                  diagnostic(
                    'RULE_SOURCE_NOT_MODIFIED_WITHOUT_SNAPSHOT',
                    'error',
                    'Remote rule source returned not-modified without a cache.',
                  ),
                ]
              : fetched.diagnostics,
          );
        const target = definition.targetGroupId
          ? { targetGroupId: definition.targetGroupId }
          : definition.targetBuiltIn
            ? { targetBuiltIn: definition.targetBuiltIn }
            : undefined;
        if (!target)
          return failure([
            diagnostic(
              'RULE_SOURCE_TARGET_MISSING',
              'error',
              'Remote rule source target is missing.',
            ),
          ]);
        const parsed = parseRuleSource({
          sourceId: definition.id,
          content: candidate.content,
          format: definition.format,
          target,
          ...(definition.upstreamTargets
            ? { upstreamTargets: definition.upstreamTargets }
            : {}),
          requireRules: true,
          ...(definition.noResolve !== undefined
            ? { noResolve: definition.noResolve }
            : {}),
        });
        if (!parsed.ok) {
          if (!previous || candidate === previous || !staleAllowed)
            return parsed;
          const fallback = parseRuleSource({
            sourceId: definition.id,
            content: previous.content,
            format: definition.format,
            target,
            ...(definition.upstreamTargets
              ? { upstreamTargets: definition.upstreamTargets }
              : {}),
            requireRules: true,
            ...(definition.noResolve !== undefined
              ? { noResolve: definition.noResolve }
              : {}),
          });
          if (!fallback.ok) return parsed;
          return success(
            {
              source: { id: definition.id, rules: fallback.value },
              snapshot: previous,
            },
            [
              diagnostic(
                'RULE_SOURCE_STALE_FALLBACK',
                'warning',
                `Using the last valid rule snapshot for ${definition.id}.`,
              ),
            ],
          );
        }
        if (candidate !== previous) checkedRuleSnapshots.push(candidate);
        return success(
          {
            source: { id: definition.id, rules: parsed.value },
            snapshot: candidate,
          },
          fetched.ok
            ? [...fetched.diagnostics, ...parsed.diagnostics]
            : [
                diagnostic(
                  'RULE_SOURCE_STALE_FALLBACK',
                  'warning',
                  `Using the last valid rule snapshot for ${definition.id}.`,
                ),
              ],
        );
      },
    });
    if (!loaded.ok) return loaded;
    const selectedProfile = profileId ?? loaded.value.document.defaultProfile;
    const compiled = compileProject({
      ...loaded.value.compileInput,
      profileId: selectedProfile,
    });
    if (!compiled.ok) return compiled;
    for (const snapshot of checkedRuleSnapshots)
      await runtime.snapshots.put(snapshot);
    return {
      ok: true,
      value: { loaded: loaded.value, compiled: compiled.value },
      diagnostics: [...loaded.diagnostics, ...compiled.diagnostics],
    };
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

const approvalKey = (pepper: Uint8Array) =>
  createHmac('sha256', pepper).update('subweave/approved-project/v1').digest();

function sealProject(
  content: Uint8Array,
  pepper: Uint8Array,
  publicationId: string,
  profileId: string,
): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', approvalKey(pepper), nonce);
  cipher.setAAD(Buffer.from(`${publicationId}\0${profileId}`));
  const body = Buffer.concat([cipher.update(content), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64');
}

type FrozenInputs = Pick<
  LoadedProject['compileInput'],
  'sources' | 'trafficRuleSources'
>;
interface ApprovalRow {
  publication_id: string;
  profile_id: string;
  sealed_project: string;
}
const followHeader = 'subweave-follow-v1\n';

function openApproval(
  row: ApprovalRow,
  pepper: Uint8Array,
): { content: string; frozenInputs?: FrozenInputs } {
  const sealed = Buffer.from(row.sealed_project, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    approvalKey(pepper),
    sealed.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from(`${row.publication_id}\0${row.profile_id}`));
  decipher.setAuthTag(sealed.subarray(12, 28));
  const content = Buffer.concat([
    decipher.update(sealed.subarray(28)),
    decipher.final(),
  ]).toString('utf8');
  return content.startsWith(followHeader)
    ? (JSON.parse(content.slice(followHeader.length)) as {
        content: string;
        frozenInputs: FrozenInputs;
      })
    : { content };
}

function approvalBytes(
  loaded: LoadedProject,
  profileId: string,
  bytes: Uint8Array,
) {
  if (
    !loaded.document.profiles.find((p) => p.id === profileId)?.followNodeEdits
  )
    return bytes;
  const external = new Set(
    loaded.document.sources.filter((s) => s.type !== 'inline').map((s) => s.id),
  );
  return new TextEncoder().encode(
    followHeader +
      JSON.stringify({
        content: new TextDecoder().decode(bytes),
        frozenInputs: {
          sources: loaded.compileInput.sources.filter((s) =>
            external.has(s.source.id),
          ),
          trafficRuleSources: loaded.compileInput.trafficRuleSources,
        },
      }),
  );
}

/** Replay one explicit edit against each approved snapshot, never the current draft. */
export async function followLocalNodeEdit(
  projectPath: string,
  dataDirectory: string,
  draft: ProjectDocument,
  payload: Record<string, unknown>,
) {
  const results: { profileId: string; ok: boolean }[] = [];
  const { sourceId, nodeId, action, proxy } = payload;
  if (
    typeof nodeId !== 'string' ||
    typeof sourceId !== 'string' ||
    !['save-node', 'save-node-metadata'].includes(String(action))
  )
    return results;
  const edited = draft.sources.find((s) => s.id === sourceId);
  if (edited?.type !== 'inline') return results;
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    for (const row of runtime.database.listApprovedProjects()) {
      const profileId = row.profile_id;
      if (!draft.profiles.find((p) => p.id === profileId)?.followNodeEdits)
        continue;
      try {
        const { content, frozenInputs } = openApproval(row, runtime.pepper);
        if (!frozenInputs) continue;
        const pointer = await runtime.database.getPointer(row.publication_id);
        if (!pointer.activeReleaseId) continue;
        const before = await loadLocalProject(projectPath, {
          projectContent: content,
          profileId,
          frozenInputs,
        });
        if (!before.ok) throw new Error('Invalid approved inputs');
        const doc = before.value.document;
        if (
          !doc.profiles.find((p) => p.id === profileId)?.followNodeEdits ||
          profilePublicationId(draft, profileId) !== row.publication_id
        )
          continue;
        const previous = compileProject({
          ...before.value.compileInput,
          profileId,
        });
        if (!previous.ok) throw new Error('Invalid approved subscription');
        const oldNodes = previous.value.renderInput.nodes;
        if (!oldNodes.some((n) => n.id === nodeId && n.sourceId === sourceId))
          continue;
        const source = doc.sources.find((s) => s.id === sourceId);
        if (source?.type !== 'inline') continue;
        let nextId = nodeId;
        if (action === 'save-node' && isProxyRecord(proxy)) {
          const index = nodeCatalog(source.content, sourceId).findIndex(
            (n) => n.id === nodeId,
          );
          const next = updateLocalNode(doc, source, { nodeId, proxy })[index];
          if (!next) throw new Error('Node replacement failed');
          nextId = next.id;
        } else if (action === 'save-node-metadata') {
          source.nodeNames = { ...source.nodeNames };
          const name = edited.nodeNames?.[nodeId];
          if (name) source.nodeNames[nodeId] = name;
          else Reflect.deleteProperty(source.nodeNames, nodeId);
          source.nodeTags = {
            ...source.nodeTags,
            [nodeId]: edited.nodeTags?.[nodeId] ?? [],
          };
        } else continue;
        const projectContent = stringify(doc, { lineWidth: 0 });
        const loaded = await loadLocalProject(projectPath, {
          projectContent,
          profileId,
          frozenInputs,
        });
        if (!loaded.ok) throw new Error('Invalid node edit');
        const compiled = compileProject({
          ...loaded.value.compileInput,
          profileId,
        });
        if (!compiled.ok) throw new Error('Compilation failed');
        // A collision must not silently drop a node or promote a previously hidden one.
        const expected = new Set(
          oldNodes.map((n) => (n.id === nodeId ? nextId : n.id)),
        );
        const actual = compiled.value.renderInput.nodes;
        if (
          expected.size !== oldNodes.length ||
          actual.length !== expected.size ||
          actual.some((n) => !expected.has(n.id))
        )
          throw new Error('Node selection changed');
        const result = await publishLocalProject(
          projectPath,
          dataDirectory,
          profileId,
          {
            content: projectContent,
            refreshPublicationId: row.publication_id,
            sealedProject: row.sealed_project,
          },
          {
            loaded: loaded.value,
            compiled: compiled.value,
            diagnostics: [...loaded.diagnostics, ...compiled.diagnostics],
          },
        );
        results.push({ profileId, ok: result.ok });
      } catch {
        results.push({ profileId, ok: false });
      }
    }
    return results;
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function refreshApprovedProjects(
  projectPath: string,
  dataDirectory: string,
) {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const results: { profileId: string; ok: boolean; codes: string[] }[] = [];
    for (const row of runtime.database.listApprovedProjects()) {
      try {
        const { content } = openApproval(row, runtime.pepper);
        const approvedDocument = projectDocumentSchema.parse(parse(content));
        if (
          approvedDocument.profiles.find((item) => item.id === row.profile_id)
            ?.autoRefresh === false
        )
          continue;
        const result = await publishLocalProject(
          projectPath,
          dataDirectory,
          row.profile_id,
          {
            content,
            refreshPublicationId: row.publication_id,
            sealedProject: row.sealed_project,
          },
        );
        results.push({
          profileId: row.profile_id,
          ok: result.ok,
          codes: result.diagnostics.map(({ code }) => code),
        });
      } catch {
        results.push({
          profileId: row.profile_id,
          ok: false,
          codes: ['REFRESH_FAILED'],
        });
      }
    }
    return results;
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function publishLocalProject(
  projectPath: string,
  dataDirectory: string,
  profileId?: string,
  approved?: {
    content: string;
    refreshPublicationId: string;
    sealedProject: string;
  },
  prepared?: {
    loaded: LoadedProject;
    compiled: CompiledProject;
    diagnostics: readonly Diagnostic[];
    artifacts?: readonly {
      target: string;
      mediaType: string;
      extension: string;
      content: string;
    }[];
  },
): Promise<Result<PublishResult>> {
  const compilation = prepared
    ? success(
        { loaded: prepared.loaded, compiled: prepared.compiled },
        prepared.diagnostics,
      )
    : await compileLocalProject(
        projectPath,
        profileId,
        dataDirectory,
        approved?.content,
      );
  const quotaWithdrawal = compilation.diagnostics.some(
    (item) =>
      item.code === 'SOURCE_QUOTA_GUARD_BLOCKED' &&
      item.metadata?.action === 'exclude',
  );
  if (quotaWithdrawal) {
    const document =
      prepared?.loaded.document ??
      projectDocumentSchema.parse(
        parse(approved?.content ?? (await readFile(projectPath, 'utf8'))),
      );
    const publicationId = profilePublicationId(document, profileId);
    const runtime = await openLocalRuntime(dataDirectory);
    try {
      const pointer = await runtime.database.getPointer(publicationId);
      if (pointer.activeReleaseId)
        await changeLocalPublication(
          dataDirectory,
          publicationId,
          pointer.activeReleaseId,
          null,
        );
    } finally {
      runtime.snapshots.close();
      runtime.database.close();
    }
    return failure([
      ...compilation.diagnostics,
      diagnostic(
        'QUOTA_PROTECTION_STOPPED',
        'error',
        '已按确认的额度保护停止此订阅分发；没有继续提供被撤回节点。请检查来源额度后再明确恢复。',
      ),
    ]);
  }
  if (!compilation.ok) return compilation;
  if (
    compilation.value.loaded.document.commonProfileId &&
    compilation.value.compiled.renderInput.nodes.length === 0
  )
    return failure([
      ...compilation.diagnostics,
      diagnostic(
        'PUBLICATION_EMPTY_NODE_RANGE',
        'error',
        '当前范围没有可输出节点，保留原在线结果，请确认来源和节点选择。',
      ),
    ]);
  const document = compilation.value.loaded.document;
  if (
    document.profiles.find(
      (profile) => profile.id === (profileId ?? document.defaultProfile),
    )?.archived
  )
    return failure([
      diagnostic(
        'PUBLICATION_PROFILE_ARCHIVED',
        'error',
        '已归档版本不能发布，请先在草稿中恢复该版本。',
      ),
    ]);
  const projectBytes = compilation.value.loaded.inputBytes[0];
  if (!projectBytes) throw new Error('发布输入缺少项目定义');
  const publicationId = profilePublicationId(document, profileId);
  if (approved && approved.refreshPublicationId !== publicationId)
    return failure([
      diagnostic(
        'APPROVAL_PUBLICATION_MISMATCH',
        'error',
        '已批准版本与发布标识不一致。',
      ),
    ]);
  const artifacts = [];
  const outputDiagnostics = [...compilation.diagnostics];
  const outputs =
    document.profiles.find(
      (profile) => profile.id === (profileId ?? document.defaultProfile),
    )?.outputs ?? document.outputs;
  for (const target of outputs) {
    const plugin = outputTargets.resolve(target);
    if (!plugin)
      return failure([diagnostic('OUTPUT_UNKNOWN', 'error', '输出插件不存在')]);
    const checkedArtifact = prepared?.artifacts?.find(
      (item) => item.target === target,
    );
    const rendered = checkedArtifact
      ? success(checkedArtifact)
      : target === 'mihomo'
        ? success(compilation.value.compiled.artifact)
        : plugin.render(compilation.value.compiled.renderInput);
    outputDiagnostics.push(...rendered.diagnostics);
    if (!rendered.ok) return failure(outputDiagnostics);
    artifacts.push({
      target,
      mediaType: rendered.value.mediaType,
      extension: rendered.value.extension,
      bytes: new TextEncoder().encode(rendered.value.content),
    });
  }
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const selectedProfileId = profileId ?? document.defaultProfile;
    const approval =
      approved &&
      !document.profiles.find((p) => p.id === selectedProfileId)
        ?.followNodeEdits
        ? undefined
        : {
            profileId: selectedProfileId,
            sealedProject: sealProject(
              approvalBytes(
                compilation.value.loaded,
                selectedProfileId,
                projectBytes,
              ),
              runtime.pepper,
              publicationId,
              selectedProfileId,
            ),
          };
    const pointer = await runtime.database.getPointer(
      profilePublicationId(compilation.value.loaded.document, profileId),
    );
    const manifestHash = inputManifestHash(compilation.value.loaded.inputBytes);
    const current = pointer.activeReleaseId
      ? await runtime.database.getRelease(pointer.activeReleaseId)
      : undefined;
    if (
      current?.compilerVersion === COMPILER_VERSION &&
      current.inputManifestHash === manifestHash &&
      current.artifacts.length === artifacts.length
    ) {
      let unchanged = true;
      for (const artifact of artifacts) {
        const sha = createHash('sha256').update(artifact.bytes).digest('hex');
        const previous = current.artifacts.find(
          (item) => item.target === artifact.target && item.sha256 === sha,
        );
        const replica = previous?.replicas.find(
          (replica) =>
            replica.storeId === runtime.artifacts.id && replica.verified,
        );
        const bytes = replica
          ? await runtime.artifacts.get(replica.objectKey)
          : undefined;
        if (
          !bytes ||
          createHash('sha256').update(bytes).digest('hex') !== sha
        ) {
          unchanged = false;
          break;
        }
      }
      if (unchanged) {
        if (
          approval &&
          !(await runtime.database.compareAndSwapPointer(
            publicationId,
            pointer.activeReleaseId,
            pointer,
            approval,
            approved?.sealedProject,
            false,
            { expectedSequence: pointer.sequence },
          ))
        )
          return failure([
            diagnostic(
              'APPROVAL_CONFLICT',
              'error',
              '发布状态已改变，请重试。',
            ),
          ]);
        return success({ release: current, pointer }, outputDiagnostics);
      }
    }
    const published = await publishRelease(
      {
        releaseId: randomUUID(),
        publicationId: profilePublicationId(
          compilation.value.loaded.document,
          profileId,
        ),
        compilerVersion: COMPILER_VERSION,
        inputManifestHash: manifestHash,
        createdAt: new Date().toISOString(),
        plugins: [
          ...defaultInputPlugins.map(({ manifest }) => manifest),
          ...outputTargets
            .manifests()
            .filter((manifest) =>
              outputs.some((target) => manifest.aliases[0] === target),
            ),
        ],
        artifacts,
        diagnostics: outputDiagnostics,
        expectedActiveReleaseId: pointer.activeReleaseId,
        replicaQuorum: 1,
      },
      [runtime.artifacts],
      {
        getRelease: runtime.database.getRelease.bind(runtime.database),
        getPointer: runtime.database.getPointer.bind(runtime.database),
        putRelease: runtime.database.putRelease.bind(runtime.database),
        compareAndSwapPointer: (id, expected, next) =>
          runtime.database.compareAndSwapPointer(
            id,
            expected,
            next,
            approval,
            approved?.sealedProject,
            false,
            { expectedSequence: pointer.sequence },
          ),
      },
    );
    return published.ok
      ? success(published.value, [
          ...outputDiagnostics,
          ...published.diagnostics,
        ])
      : failure([...outputDiagnostics, ...published.diagnostics]);
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function createLocalToken(
  publicationId: string,
  dataDirectory: string,
  expiresAt?: string,
  options?: { readonly targets?: readonly string[]; readonly note?: string },
): Promise<
  Result<CreatedDistributionToken & { paths: Record<string, string> }>
> {
  if (
    expiresAt &&
    (!Number.isFinite(Date.parse(expiresAt)) ||
      Date.parse(expiresAt) <= Date.now())
  )
    return failure([
      diagnostic(
        'TOKEN_EXPIRY_INVALID',
        'error',
        'Token expiry must be a future ISO date.',
      ),
    ]);
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const created = createDistributionToken(
      randomUUID(),
      publicationId,
      runtime.pepper,
      new Date().toISOString(),
      expiresAt,
    );
    const pointer = await runtime.database.getPointer(publicationId);
    const active = pointer.activeReleaseId
      ? await runtime.database.getRelease(pointer.activeReleaseId)
      : undefined;
    const allowedTargets = options?.targets ??
      active?.artifacts.map((item) => item.target) ?? ['mihomo'];
    const nonce = randomBytes(12);
    const key = createHmac('sha256', runtime.pepper)
      .update('subweave/managed-link/v1')
      .digest();
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from(`${publicationId}\0${created.record.id}`));
    const encrypted = Buffer.concat([
      cipher.update(created.token, 'utf8'),
      cipher.final(),
    ]);
    const record: DistributionTokenRecord = {
      ...created.record,
      sealedToken: Buffer.concat([
        nonce,
        cipher.getAuthTag(),
        encrypted,
      ]).toString('base64'),
      allowedTargets: [...new Set(allowedTargets)],
      opaqueNonces: Object.fromEntries(
        allowedTargets.map((target) => [
          target,
          randomBytes(12).toString('base64url'),
        ]),
      ),
      ...(options?.note ? { note: options.note.slice(0, 256) } : {}),
    };
    await runtime.database.put(record);
    return {
      ok: true,
      value: {
        token: created.token,
        record,
        paths: Object.fromEntries(
          allowedTargets.map((target) => [
            target,
            opaqueSubscriptionPath(
              publicationId,
              created.token,
              target,
              runtime.pepper,
              Buffer.from(record.opaqueNonces?.[target] ?? '', 'base64url'),
            ),
          ]),
        ),
      },
      diagnostics: [],
    };
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function readLocalLinks(
  publicationId: string,
  dataDirectory: string,
) {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const records = await runtime.database.listByPublication(publicationId);
    return await Promise.all(
      records.map(async (record) => {
        let path: string | undefined;
        let paths: Record<string, string> | undefined;
        if (
          record.sealedToken &&
          !record.revokedAt &&
          (!record.expiresAt || Date.parse(record.expiresAt) > Date.now())
        ) {
          try {
            const sealed = Buffer.from(record.sealedToken, 'base64');
            const key = createHmac('sha256', runtime.pepper)
              .update('subweave/managed-link/v1')
              .digest();
            const decipher = createDecipheriv(
              'aes-256-gcm',
              key,
              sealed.subarray(0, 12),
            );
            decipher.setAAD(Buffer.from(`${publicationId}\0${record.id}`));
            decipher.setAuthTag(sealed.subarray(12, 28));
            const token = Buffer.concat([
              decipher.update(sealed.subarray(28)),
              decipher.final(),
            ]).toString('utf8');
            if (!/^[A-Za-z0-9_-]{43}$/u.test(token))
              throw new Error('invalid secret');
            const targets = record.allowedTargets ?? ['mihomo', 'uri'];
            const opaqueNonces =
              record.opaqueNonces ??
              Object.fromEntries(
                targets.map((target) => [
                  target,
                  randomBytes(12).toString('base64url'),
                ]),
              );
            if (!record.opaqueNonces)
              await runtime.database.put({ ...record, opaqueNonces });
            paths = Object.fromEntries(
              targets.map((target) => [
                target,
                opaqueSubscriptionPath(
                  publicationId,
                  token,
                  target,
                  runtime.pepper,
                  Buffer.from(opaqueNonces[target] ?? '', 'base64url'),
                ),
              ]),
            );
            path = paths[record.allowedTargets?.[0] ?? 'mihomo'];
          } catch {
            /* Legacy or damaged recoverable secrets do not invalidate the verifier. */
          }
        }
        return {
          id: record.id,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
          revokedAt: record.revokedAt,
          note: record.note,
          targets: record.allowedTargets,
          ...(path ? { path } : {}),
          ...(paths ? { paths } : {}),
        };
      }),
    );
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function changeLocalPublication(
  dataDirectory: string,
  publicationId: string,
  expectedReleaseId: string | null,
  releaseId: string | null,
) {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const pointer = await runtime.database.getPointer(publicationId);
    if (
      pointer.activeReleaseId !== expectedReleaseId ||
      (!releaseId && !pointer.activeReleaseId)
    )
      return false;
    if (releaseId) {
      const release = await runtime.database.getRelease(releaseId);
      if (
        release?.publicationId !== publicationId ||
        !['active', 'superseded'].includes(release.state) ||
        !release.artifacts.length
      )
        throw new Error('该历史版本不属于此订阅，或未成功发布');
      for (const artifact of release.artifacts) {
        const replica = artifact.replicas.find(
          (item) => item.storeId === runtime.artifacts.id && item.verified,
        );
        const bytes = replica
          ? await runtime.artifacts.get(replica.objectKey)
          : undefined;
        if (
          !bytes ||
          bytes.byteLength !== artifact.size ||
          createHash('sha256').update(bytes).digest('hex') !== artifact.sha256
        )
          throw new Error('历史制品缺失或损坏，未修改当前订阅');
      }
    }
    // Clearing approval and changing the pointer are atomic. A concurrent refresh must not undo this action.
    return await runtime.database.compareAndSwapPointer(
      publicationId,
      pointer.activeReleaseId,
      {
        publicationId,
        activeReleaseId: releaseId,
        previousReleaseId: pointer.activeReleaseId,
        sequence: pointer.sequence + 1,
      },
      undefined,
      undefined,
      true,
      { expectedSequence: pointer.sequence },
    );
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function exportLocalBundle(
  publicationId: string,
  dataDirectory: string,
  privateKey: Uint8Array,
): Promise<string> {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const bundle = await createDistributionBundle(
      publicationId,
      new Date().toISOString(),
      runtime.database,
      [runtime.artifacts],
      runtime.database,
      privateKey,
    );
    return `${JSON.stringify(bundle)}\n`;
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function listLocalTokens(
  publicationId: string,
  dataDirectory: string,
): Promise<readonly DistributionTokenRecord[]> {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    return await runtime.database.listByPublication(publicationId);
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function revokeLocalToken(
  token: string,
  dataDirectory: string,
): Promise<boolean> {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    return await runtime.database.revokeByPrefix(
      tokenPrefix(token, runtime.pepper),
      new Date().toISOString(),
    );
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export async function backupLocalRuntime(
  dataDirectory: string,
  outputDirectory: string,
): Promise<void> {
  const output = resolve(outputDirectory);
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    await mkdir(output, { recursive: false, mode: 0o700 });
    await runtime.database.backup(join(output, 'subweave.sqlite'));
    await cp(join(runtime.root, 'artifacts'), join(output, 'artifacts'), {
      recursive: true,
      errorOnExist: true,
      force: false,
    }).catch((error: unknown) => {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ))
        throw error;
    });
    if (!process.env.SUBWEAVE_TOKEN_PEPPER)
      await cp(
        join(runtime.root, 'token.pepper'),
        join(output, 'token.pepper'),
        {
          errorOnExist: true,
          force: false,
        },
      );
    await writeFile(
      join(output, 'backup.json'),
      `${JSON.stringify({ version: 1, createdAt: new Date().toISOString() })}\n`,
      { encoding: 'utf8', flag: 'wx', mode: 0o600 },
    );
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}
