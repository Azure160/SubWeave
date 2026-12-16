import { createHash } from 'node:crypto';

import type { Diagnostic, Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import type {
  ArtifactInput,
  ArtifactReplica,
  PublishRequest,
  PublishResult,
  ReleaseArtifact,
  ReleaseManifest,
} from './model.js';
import type { ArtifactStore, ReleaseStore } from './ports.js';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function objectKey(artifact: ArtifactInput, hash: string): string {
  return `sha256/${hash.slice(0, 2)}/${hash}.${artifact.extension}`;
}

async function writeReplica(
  store: ArtifactStore,
  key: string,
  bytes: Uint8Array,
  expectedHash: string,
): Promise<ArtifactReplica | undefined> {
  try {
    await store.putIfAbsent(key, bytes);
    const stored = await store.get(key);
    if (!stored || sha256(stored) !== expectedHash) return undefined;
    return { storeId: store.id, objectKey: key, verified: true };
  } catch {
    return undefined;
  }
}

async function stageArtifact(
  artifact: ArtifactInput,
  stores: readonly ArtifactStore[],
  quorum: number,
): Promise<Result<ReleaseArtifact>> {
  const hash = sha256(artifact.bytes);
  const key = objectKey(artifact, hash);
  const attempts = await Promise.all(
    stores.map((store) => writeReplica(store, key, artifact.bytes, hash)),
  );
  const replicas = attempts
    .filter((replica): replica is ArtifactReplica => replica !== undefined)
    .sort((left, right) => left.storeId.localeCompare(right.storeId, 'en'));
  if (replicas.length < quorum) {
    return failure([
      diagnostic(
        'PUBLISH_REPLICA_QUORUM_FAILED',
        'error',
        `Artifact ${artifact.target} reached ${String(replicas.length)} verified replicas; ${String(quorum)} required.`,
        {
          metadata: {
            target: artifact.target,
            verified: replicas.length,
            quorum,
          },
        },
      ),
    ]);
  }
  return success({
    target: artifact.target,
    mediaType: artifact.mediaType,
    extension: artifact.extension,
    sha256: hash,
    size: artifact.bytes.byteLength,
    replicas,
  });
}

function validateRequest(
  request: PublishRequest,
  stores: readonly ArtifactStore[],
): readonly Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  if (!request.artifacts.length)
    diagnostics.push(
      diagnostic(
        'PUBLISH_ARTIFACTS_EMPTY',
        'error',
        'A release requires at least one artifact.',
      ),
    );
  if (request.replicaQuorum < 1 || request.replicaQuorum > stores.length)
    diagnostics.push(
      diagnostic(
        'PUBLISH_QUORUM_INVALID',
        'error',
        'Replica quorum must be between one and the number of configured stores.',
      ),
    );
  const targets = request.artifacts.map(({ target }) => target);
  if (new Set(targets).size !== targets.length)
    diagnostics.push(
      diagnostic(
        'PUBLISH_TARGET_DUPLICATE',
        'error',
        'Artifact targets must be unique per release.',
      ),
    );
  const storeIds = stores.map(({ id }) => id);
  if (new Set(storeIds).size !== storeIds.length)
    diagnostics.push(
      diagnostic(
        'PUBLISH_STORE_ID_DUPLICATE',
        'error',
        'Artifact store IDs must be unique.',
      ),
    );
  return diagnostics;
}

export async function publishRelease(
  request: PublishRequest,
  stores: readonly ArtifactStore[],
  releases: ReleaseStore,
): Promise<Result<PublishResult>> {
  const requestDiagnostics = validateRequest(request, stores);
  if (requestDiagnostics.length) return failure(requestDiagnostics);

  const staged = await Promise.all(
    request.artifacts.map((artifact) =>
      stageArtifact(artifact, stores, request.replicaQuorum),
    ),
  );
  const stagingDiagnostics = staged.flatMap(({ diagnostics }) => diagnostics);
  if (staged.some((result) => !result.ok)) {
    const current = await releases.getPointer(request.publicationId);
    const failed: ReleaseManifest = {
      id: request.releaseId,
      sequence: current.sequence + 1,
      publicationId: request.publicationId,
      compilerVersion: request.compilerVersion,
      inputManifestHash: request.inputManifestHash,
      createdAt: request.createdAt,
      plugins: request.plugins,
      artifacts: staged.flatMap((result) => (result.ok ? [result.value] : [])),
      diagnostics: [...(request.diagnostics ?? []), ...stagingDiagnostics],
      state: 'failed',
    };
    await releases.putRelease(failed);
    return failure(stagingDiagnostics);
  }

  const current = await releases.getPointer(request.publicationId);
  if (current.activeReleaseId !== request.expectedActiveReleaseId) {
    return failure([
      diagnostic(
        'PUBLISH_ACTIVE_CONFLICT',
        'error',
        'The active release changed while this publication was being prepared.',
      ),
    ]);
  }
  const release: ReleaseManifest = {
    id: request.releaseId,
    sequence: current.sequence + 1,
    publicationId: request.publicationId,
    compilerVersion: request.compilerVersion,
    inputManifestHash: request.inputManifestHash,
    createdAt: request.createdAt,
    plugins: [...request.plugins].sort((a, b) =>
      a.id.localeCompare(b.id, 'en'),
    ),
    artifacts: staged
      .filter(
        (result): result is Extract<typeof result, { ok: true }> => result.ok,
      )
      .map(({ value }) => value)
      .sort((a, b) => a.target.localeCompare(b.target, 'en')),
    diagnostics: request.diagnostics ?? [],
    state: 'active',
  };
  await releases.putRelease(release);
  const pointer = {
    publicationId: request.publicationId,
    activeReleaseId: release.id,
    previousReleaseId: current.activeReleaseId,
    sequence: release.sequence,
  };
  const activated = await releases.compareAndSwapPointer(
    request.publicationId,
    request.expectedActiveReleaseId,
    pointer,
  );
  if (!activated) {
    await releases.putRelease({ ...release, state: 'failed' });
    return failure([
      diagnostic(
        'PUBLISH_ACTIVE_CONFLICT',
        'error',
        'Concurrent publication won the active pointer race.',
      ),
    ]);
  }
  if (current.activeReleaseId) {
    const previous = await releases.getRelease(current.activeReleaseId);
    if (previous)
      await releases.putRelease({ ...previous, state: 'superseded' });
  }
  return success({ release, pointer }, stagingDiagnostics);
}
