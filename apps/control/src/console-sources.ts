import { openLocalRuntime } from '@subweave/cli/runtime';
import { mergeSourceNodes, type SourceNodes } from '@subweave/compiler';
import {
  nodeCatalog,
  parseNodeSource,
  readProjectNodeSource,
  resolveCompositionProfile,
  type ProjectDocument,
} from '@subweave/project';

/** Local snapshots only: this read never fetches a remote subscription. */
export async function readSourcesState(
  projectPath: string,
  dataDirectory: string,
  document: ProjectDocument,
) {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const canonicalSources: SourceNodes[] = [];
    const sources = await Promise.all(
      document.sources.map(async (source) => {
        let stored;
        let snapshotError = false;
        if (source.type === 'url') {
          try {
            stored = await runtime.snapshots.getLatest(source.id);
          } catch {
            snapshotError = true;
          }
        }
        const snapshot =
          stored &&
          source.type === 'url' &&
          (stored.requestedUrl ?? stored.finalUrl) === source.url
            ? stored
            : undefined;
        let nodes = null;
        try {
          const content =
            source.type === 'url'
              ? snapshot?.content
              : await readProjectNodeSource(projectPath, source);
          if (content !== undefined) {
            const canonical = parseNodeSource(content, source.id);
            canonicalSources.push({
              source: {
                id: source.id,
                name: source.name,
                priority: source.priority,
                ...(source.type === 'url' && source.conflictPolicy !== undefined
                  ? { conflictPolicy: source.conflictPolicy }
                  : {}),
              },
              nodes: canonical
                .filter((node) => !source.disabledNodeIds?.includes(node.id))
                .map((node) => ({
                  ...node,
                  tags: [
                    ...new Set([
                      ...node.tags,
                      ...(source.nodeTags?.[node.id] ?? []),
                    ]),
                  ],
                  displayName:
                    source.nodeNames?.[node.id] ??
                    `${source.namePrefix ?? ''}${node.displayName}`,
                })),
            });
            nodes = nodeCatalog(content, source.id);
          }
        } catch {
          // A broken source must not hide the remaining sources or expose
          // raw parser errors containing subscription credentials.
        }
        return {
          id: source.id,
          name: source.name,
          type: source.type,
          metered: source.type === 'url' && source.metered === true,
          fetchedAt: snapshot?.fetchedAt ?? null,
          usage: snapshot?.usage ?? null,
          ...(snapshotError
            ? {
                error:
                  '缓存无法读取，请检查数据密钥或重新读取此来源。其他来源仍可使用。',
              }
            : {}),
          nodes,
        };
      }),
    );
    let commonSourceIds: readonly string[] | undefined;
    try {
      commonSourceIds = document.commonProfileId
        ? resolveCompositionProfile(document, document.commonProfileId)
            .sourceIds
        : undefined;
    } catch {
      // Broken inheritance is reported by /api/composition; retain raw rows.
      commonSourceIds = [];
    }
    const merged = mergeSourceNodes(
      canonicalSources.filter(
        ({ source }) => !commonSourceIds || commonSourceIds.includes(source.id),
      ),
      document.merge as Parameters<typeof mergeSourceNodes>[1],
    );
    const nodeConflicts = merged.ok
      ? merged.value.conflicts.flatMap((conflict) =>
          conflict.candidates
            .filter((candidate) => !candidate.selected)
            .map((candidate) => ({
              nodeId: candidate.nodeId,
              sourceId: candidate.sourceId,
              winnerNodeIds: conflict.winnerNodeIds,
              winnerNames: conflict.candidates
                .filter((item) => item.selected)
                .map((item) => item.displayName),
            })),
        )
      : [];
    return { sources, nodeConflicts };
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}

export function publicationIds(document: ProjectDocument) {
  return new Set(
    document.profiles.flatMap((profile) => {
      if (profile.common) return [];
      const id =
        profile.publicationId ??
        (profile.id === document.defaultProfile
          ? document.publicationId
          : undefined);
      return id ? [id] : [];
    }),
  );
}

export async function readPublicationsState(
  dataDirectory: string,
  document: ProjectDocument,
  selected?: string | null,
) {
  const runtime = await openLocalRuntime(dataDirectory);
  try {
    const managed = publicationIds(document);
    return {
      // Keep orphaned live links visible to emergency stop controls only.
      publications: runtime.database
        .listPublications()
        .filter((p) => managed.has(p.publication_id) || p.active_release_id)
        .map((p) => ({
          id: p.publication_id,
          activeReleaseId: p.active_release_id,
          refreshing: p.refreshing === 1,
        })),
      ...(selected !== undefined
        ? {
            history:
              selected && managed.has(selected)
                ? runtime.database.listReleases(selected).map((r) => ({
                    id: r.id,
                    createdAt: r.createdAt,
                    sequence: r.sequence,
                    state: r.state,
                    targets: r.artifacts.map((a) => a.target),
                  }))
                : [],
          }
        : {}),
    };
  } finally {
    runtime.snapshots.close();
    runtime.database.close();
  }
}
