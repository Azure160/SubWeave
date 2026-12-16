import { createHash, timingSafeEqual } from 'node:crypto';

import type { Result } from '@subweave/domain';
import { diagnostic, failure, success } from '@subweave/domain';

import type { ArtifactStore, ReleaseStore } from './ports.js';
import type { DistributionTokenStore } from './ports.js';
import { authorizeDistribution } from './token.js';

export type DistributionMethod = 'GET' | 'HEAD';

export interface DistributionRequest {
  readonly publicationId: string;
  readonly target: string;
  readonly method: DistributionMethod;
  readonly ifNoneMatch?: string;
}

export interface DistributionResponse {
  readonly status: 200 | 304;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: Uint8Array;
}

export interface AuthorizedDistributionRequest extends DistributionRequest {
  readonly token: string;
  readonly now: string;
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function hashesEqual(actual: string, expected: string): boolean {
  const left = Buffer.from(actual, 'hex');
  const right = Buffer.from(expected, 'hex');
  return left.byteLength === right.byteLength && timingSafeEqual(left, right);
}

function etag(hash: string): string {
  return `"sha256-${hash}"`;
}

export async function distribute(
  request: DistributionRequest,
  releases: ReleaseStore,
  stores: readonly ArtifactStore[],
): Promise<Result<DistributionResponse>> {
  const pointer = await releases.getPointer(request.publicationId);
  if (!pointer.activeReleaseId) {
    return failure([
      diagnostic(
        'DISTRIBUTION_RELEASE_MISSING',
        'error',
        'No active release exists.',
      ),
    ]);
  }
  const release = await releases.getRelease(pointer.activeReleaseId);
  if (!release) {
    return failure([
      diagnostic(
        'DISTRIBUTION_MANIFEST_MISSING',
        'error',
        'The active release manifest is unavailable.',
      ),
    ]);
  }
  const artifact = release.artifacts.find(
    ({ target }) => target === request.target,
  );
  if (!artifact) {
    return failure([
      diagnostic(
        'DISTRIBUTION_TARGET_MISSING',
        'error',
        'The requested target is not present in the active release.',
      ),
    ]);
  }
  const responseEtag = etag(artifact.sha256);
  const headers = {
    'cache-control': 'private, max-age=0, must-revalidate',
    'content-type': artifact.mediaType,
    etag: responseEtag,
    'x-subweave-release': release.id,
  };
  if (request.ifNoneMatch === responseEtag)
    return success({ status: 304, headers });
  if (request.method === 'HEAD') return success({ status: 200, headers });

  const storeMap = new Map(stores.map((store) => [store.id, store]));
  for (const replica of artifact.replicas) {
    const store = storeMap.get(replica.storeId);
    if (!store) continue;
    try {
      const bytes = await store.get(replica.objectKey);
      if (bytes && hashesEqual(sha256(bytes), artifact.sha256)) {
        return success({ status: 200, headers, body: bytes });
      }
    } catch {
      // A verified fallback replica may still be available.
    }
  }
  return failure([
    diagnostic(
      'DISTRIBUTION_ARTIFACT_UNAVAILABLE',
      'error',
      'No verified artifact replica is currently readable.',
    ),
  ]);
}

export async function distributeAuthorized(
  request: AuthorizedDistributionRequest,
  releases: ReleaseStore,
  stores: readonly ArtifactStore[],
  tokens: DistributionTokenStore,
  pepper: Uint8Array,
): Promise<Result<DistributionResponse>> {
  const authorized = await authorizeDistribution(
    request.publicationId,
    request.token,
    tokens,
    pepper,
    request.now,
    request.target,
  );
  if (!authorized) {
    return failure([
      diagnostic(
        'DISTRIBUTION_UNAUTHORIZED',
        'error',
        'The subscription credential is not valid.',
      ),
    ]);
  }
  return distribute(request, releases, stores);
}
