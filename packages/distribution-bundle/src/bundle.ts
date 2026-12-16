import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} from 'node:crypto';

import { canonicalJson } from '@subweave/domain';
import type {
  ArtifactStore,
  DistributionTokenRecord,
  DistributionTokenStore,
  ReleaseStore,
} from '@subweave/release';

export interface BundledArtifact {
  readonly target: string;
  readonly mediaType: string;
  readonly extension: string;
  readonly sha256: string;
  readonly content: string;
}

export interface UnsignedDistributionBundle {
  readonly version: 1;
  readonly publicationId: string;
  readonly releaseId: string;
  readonly sequence: number;
  readonly generatedAt: string;
  readonly artifacts: readonly BundledArtifact[];
  readonly tokens: readonly DistributionTokenRecord[];
}

export interface DistributionBundle extends UnsignedDistributionBundle {
  readonly signature: string;
}

function signature(
  bundle: UnsignedDistributionBundle,
  privateKey: Uint8Array,
): Buffer {
  return sign(
    null,
    Buffer.from(canonicalJson(bundle), 'utf8'),
    createPrivateKey({
      key: Buffer.from(privateKey),
      format: 'der',
      type: 'pkcs8',
    }),
  );
}

export async function createDistributionBundle(
  publicationId: string,
  generatedAt: string,
  releases: ReleaseStore,
  artifacts: readonly ArtifactStore[],
  tokens: DistributionTokenStore,
  privateKey: Uint8Array,
): Promise<DistributionBundle> {
  const pointer = await releases.getPointer(publicationId);
  if (!pointer.activeReleaseId)
    throw new Error(`Publication ${publicationId} has no active release.`);
  const release = await releases.getRelease(pointer.activeReleaseId);
  if (release?.state !== 'active')
    throw new Error('The active release manifest is unavailable.');
  const bundled: BundledArtifact[] = [];
  for (const artifact of release.artifacts) {
    let bytes: Uint8Array | undefined;
    for (const replica of artifact.replicas.filter(
      ({ verified }) => verified,
    )) {
      const store = artifacts.find(({ id }) => id === replica.storeId);
      try {
        const candidate = await store?.get(replica.objectKey);
        if (
          candidate &&
          createHash('sha256').update(candidate).digest('hex') ===
            artifact.sha256
        ) {
          bytes = candidate;
          break;
        }
      } catch {
        /* Another verified replica may still be available. */
      }
    }
    if (!bytes) throw new Error(`Artifact ${artifact.target} is unavailable.`);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== artifact.sha256)
      throw new Error(`Artifact ${artifact.target} failed hash verification.`);
    bundled.push({
      target: artifact.target,
      mediaType: artifact.mediaType,
      extension: artifact.extension,
      sha256: artifact.sha256,
      content: Buffer.from(bytes).toString('base64'),
    });
  }
  const unsigned: UnsignedDistributionBundle = {
    version: 1,
    publicationId,
    releaseId: release.id,
    sequence: pointer.sequence,
    generatedAt,
    artifacts: bundled,
    tokens: (await tokens.listByPublication(publicationId)).map((record) => ({
      id: record.id,
      publicationId: record.publicationId,
      prefix: record.prefix,
      verifier: record.verifier,
      createdAt: record.createdAt,
      ...(record.expiresAt ? { expiresAt: record.expiresAt } : {}),
      ...(record.revokedAt ? { revokedAt: record.revokedAt } : {}),
      ...(record.allowedTargets
        ? { allowedTargets: [...record.allowedTargets] }
        : {}),
    })),
  };
  return {
    ...unsigned,
    signature: signature(unsigned, privateKey).toString('base64url'),
  };
}

export function verifyDistributionBundle(
  candidate: unknown,
  publicKey: Uint8Array,
): candidate is DistributionBundle {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
    return false;
  const value = candidate as Record<string, unknown>;
  const allowed = new Set([
    'version',
    'publicationId',
    'releaseId',
    'sequence',
    'generatedAt',
    'artifacts',
    'tokens',
    'signature',
  ]);
  if (
    Object.keys(value).some((name) => !allowed.has(name)) ||
    value.version !== 1 ||
    typeof value.publicationId !== 'string' ||
    typeof value.releaseId !== 'string' ||
    !Number.isSafeInteger(value.sequence) ||
    typeof value.generatedAt !== 'string' ||
    !Array.isArray(value.artifacts) ||
    !Array.isArray(value.tokens) ||
    typeof value.signature !== 'string'
  )
    return false;
  const artifactValues = value.artifacts as readonly unknown[];
  const tokenValues = value.tokens as readonly unknown[];
  const artifactsValid = artifactValues.every((candidateArtifact) => {
    if (
      !candidateArtifact ||
      typeof candidateArtifact !== 'object' ||
      Array.isArray(candidateArtifact)
    )
      return false;
    const artifact = candidateArtifact as Record<string, unknown>;
    if (
      Object.keys(artifact).some(
        (name) =>
          !['target', 'mediaType', 'extension', 'sha256', 'content'].includes(
            name,
          ),
      ) ||
      typeof artifact.target !== 'string' ||
      typeof artifact.mediaType !== 'string' ||
      typeof artifact.extension !== 'string' ||
      typeof artifact.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/u.test(artifact.sha256) ||
      typeof artifact.content !== 'string'
    )
      return false;
    return (
      createHash('sha256')
        .update(Buffer.from(artifact.content, 'base64'))
        .digest('hex') === artifact.sha256
    );
  });
  const tokensValid = tokenValues.every((candidateToken) => {
    if (
      !candidateToken ||
      typeof candidateToken !== 'object' ||
      Array.isArray(candidateToken)
    )
      return false;
    const token = candidateToken as Record<string, unknown>;
    const allowedTokenKeys = new Set([
      'id',
      'publicationId',
      'prefix',
      'verifier',
      'createdAt',
      'expiresAt',
      'revokedAt',
      'allowedTargets',
    ]);
    return (
      Object.keys(token).every((key) => allowedTokenKeys.has(key)) &&
      typeof token.id === 'string' &&
      typeof token.publicationId === 'string' &&
      typeof token.prefix === 'string' &&
      typeof token.verifier === 'string' &&
      typeof token.createdAt === 'string' &&
      (token.expiresAt === undefined || typeof token.expiresAt === 'string') &&
      (token.revokedAt === undefined || typeof token.revokedAt === 'string') &&
      (token.allowedTargets === undefined ||
        (Array.isArray(token.allowedTargets) &&
          token.allowedTargets.length <= 64 &&
          token.allowedTargets.every((item) => typeof item === 'string')))
    );
  });
  if (!artifactsValid || !tokensValid) return false;
  const typed = value as unknown as DistributionBundle;
  const { signature: encoded, ...unsigned } = typed;
  let supplied: Buffer;
  try {
    supplied = Buffer.from(encoded, 'base64url');
  } catch {
    return false;
  }
  let valid = false;
  try {
    valid = verify(
      null,
      Buffer.from(canonicalJson(unsigned), 'utf8'),
      createPublicKey({
        key: Buffer.from(publicKey),
        format: 'der',
        type: 'spki',
      }),
      supplied,
    );
  } catch {
    return false;
  }
  if (!valid) return false;
  return true;
}
