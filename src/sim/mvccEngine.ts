import { canonicalJson, fnv1aHex } from './hash';
import type {
  DocumentTree,
  HttpResult,
  JsonRecord,
  MvccStore,
  RevisionNode,
} from './types';

/**
 * Pure TypeScript simulation of Apache CouchDB's MVCC & Revision Tree engine.
 *
 * Key authentic behaviors:
 * 1. Documents are immutable per revision: `_rev` is `<generation>-<hash>`.
 * 2. Local PUT/DELETE requires supplying the current winning `_rev` (optimistic locking).
 *    A stale or missing `_rev` returns HTTP `409 Conflict` with zero database locks held.
 * 3. Replicated concurrent writes attach as sibling branches on the revision tree DAG.
 * 4. Winning revision is selected deterministically on every node without coordination:
 *    - Non-deleted leaf revisions beat deleted (tombstone) leaves.
 *    - Highest revision generation wins.
 *    - Ties are broken lexicographically by the full `_rev` string.
 */

export function parseRev(rev: string): { generation: number; hash: string } {
  const dashIdx = rev.indexOf('-');
  if (dashIdx === -1) {
    return { generation: 0, hash: rev };
  }
  return {
    generation: Number.parseInt(rev.slice(0, dashIdx), 10) || 0,
    hash: rev.slice(dashIdx + 1),
  };
}

export function computeNextRev(
  docId: string,
  parentRev: string | null,
  data: JsonRecord,
  deleted: boolean,
  author: string,
): { rev: string; generation: number } {
  const parentGen = parentRev ? parseRev(parentRev).generation : 0;
  const generation = parentGen + 1;
  const material = `${docId}|${parentRev ?? 'root'}|${deleted ? 'DEL' : 'LIVE'}|${author}|${canonicalJson(data)}`;
  const hash = fnv1aHex(material, 6);
  return { rev: `${generation}-${hash}`, generation };
}

export function getLeafRevs(tree: DocumentTree): RevisionNode[] {
  const parentSet = new Set<string>();
  for (const node of Object.values(tree.nodes)) {
    if (node.parentRev) {
      parentSet.add(node.parentRev);
    }
  }
  return Object.values(tree.nodes).filter((node) => !parentSet.has(node.rev));
}

export function compareRevNodes(a: RevisionNode, b: RevisionNode): number {
  // Non-deleted leaves always beat deleted leaves in CouchDB
  if (a.deleted !== b.deleted) {
    return a.deleted ? -1 : 1;
  }
  // Longer revision branch (higher generation) wins
  if (a.generation !== b.generation) {
    return a.generation - b.generation;
  }
  // Lexicographical tie-break on rev hash (deterministic across all replicas)
  if (a.rev === b.rev) return 0;
  return a.rev > b.rev ? 1 : -1;
}

export function recomputeWinner(tree: DocumentTree): DocumentTree {
  const leaves = getLeafRevs(tree);
  if (leaves.length === 0) {
    return tree;
  }
  const sorted = [...leaves].sort((a, b) => compareRevNodes(b, a));
  const winner = sorted[0];
  const liveConflicts = sorted
    .slice(1)
    .filter((leaf) => !leaf.deleted)
    .map((leaf) => leaf.rev);

  return {
    ...tree,
    winningRev: winner.rev,
    conflictRevs: liveConflicts,
  };
}

export function createMvccStore(): MvccStore {
  return {
    docs: {},
    updateSeq: 0,
  };
}

export function getDocument(
  store: MvccStore,
  docId: string,
  includeConflicts = false,
): HttpResult<JsonRecord> {
  const tree = store.docs[docId];
  if (!tree) {
    return {
      status: 404,
      statusText: 'Not Found',
      ok: false,
      body: { error: 'not_found', reason: 'missing' },
      headers: { 'Content-Type': 'application/json' },
    };
  }
  const winner = tree.nodes[tree.winningRev];
  if (!winner || winner.deleted) {
    return {
      status: 404,
      statusText: 'Not Found',
      ok: false,
      body: { error: 'not_found', reason: 'deleted' },
      headers: { 'Content-Type': 'application/json' },
    };
  }

  const body: JsonRecord = {
    _id: docId,
    _rev: winner.rev,
    ...winner.data,
  };
  if (includeConflicts && tree.conflictRevs.length > 0) {
    body._conflicts = [...tree.conflictRevs];
  }

  return {
    status: 200,
    statusText: 'OK',
    ok: true,
    body,
    headers: {
      'Content-Type': 'application/json',
      ETag: `"${winner.rev}"`,
    },
  };
}

export function putDocument(
  store: MvccStore,
  docId: string,
  data: JsonRecord,
  options?: { expectedRev?: string; author?: string; timestamp?: number },
): { store: MvccStore; result: HttpResult<JsonRecord> } {
  const cleanId = docId.trim();
  const author = options?.author ?? 'client';
  const timestamp = options?.timestamp ?? store.updateSeq + 1;
  const existing = store.docs[cleanId];

  // Strip reserved fields from user payload
  const cleanData: JsonRecord = {};
  for (const [k, v] of Object.entries(data)) {
    if (!k.startsWith('_')) {
      cleanData[k] = v;
    }
  }

  if (existing) {
    const winner = existing.nodes[existing.winningRev];
    if (!winner.deleted && options?.expectedRev !== winner.rev) {
      return {
        store,
        result: {
          status: 409,
          statusText: 'Conflict',
          ok: false,
          body: {
            error: 'conflict',
            reason: `Document update conflict: expected _rev "${winner.rev}", got "${options?.expectedRev ?? '(none)'}"`,
          },
          headers: { 'Content-Type': 'application/json' },
        },
      };
    }

    const parentRev = winner.rev;
    const { rev, generation } = computeNextRev(cleanId, parentRev, cleanData, false, author);
    const newSeq = store.updateSeq + 1;
    const newNode: RevisionNode = {
      rev,
      generation,
      parentRev,
      data: cleanData,
      deleted: false,
      author,
      timestamp,
    };

    const updatedTree = recomputeWinner({
      ...existing,
      updateSeq: newSeq,
      nodes: {
        ...existing.nodes,
        [rev]: newNode,
      },
    });

    return {
      store: {
        updateSeq: newSeq,
        docs: {
          ...store.docs,
          [cleanId]: updatedTree,
        },
      },
      result: {
        status: 201,
        statusText: 'Created',
        ok: true,
        body: { ok: true, id: cleanId, rev },
        headers: {
          'Content-Type': 'application/json',
          ETag: `"${rev}"`,
        },
      },
    };
  }

  // Brand-new document creation
  if (options?.expectedRev) {
    return {
      store,
      result: {
        status: 409,
        statusText: 'Conflict',
        ok: false,
        body: {
          error: 'conflict',
          reason: `Cannot specify _rev "${options.expectedRev}" when creating new document "${cleanId}"`,
        },
        headers: { 'Content-Type': 'application/json' },
      },
    };
  }

  const { rev, generation } = computeNextRev(cleanId, null, cleanData, false, author);
  const newSeq = store.updateSeq + 1;
  const rootNode: RevisionNode = {
    rev,
    generation,
    parentRev: null,
    data: cleanData,
    deleted: false,
    author,
    timestamp,
  };

  const newTree: DocumentTree = {
    id: cleanId,
    nodes: { [rev]: rootNode },
    winningRev: rev,
    conflictRevs: [],
    updateSeq: newSeq,
  };

  return {
    store: {
      updateSeq: newSeq,
      docs: {
        ...store.docs,
        [cleanId]: newTree,
      },
    },
    result: {
      status: 201,
      statusText: 'Created',
      ok: true,
      body: { ok: true, id: cleanId, rev },
      headers: {
        'Content-Type': 'application/json',
        ETag: `"${rev}"`,
      },
    },
  };
}

export function deleteDocument(
  store: MvccStore,
  docId: string,
  expectedRev: string,
  author = 'client',
): { store: MvccStore; result: HttpResult<JsonRecord> } {
  const existing = store.docs[docId];
  if (!existing) {
    return {
      store,
      result: {
        status: 404,
        statusText: 'Not Found',
        ok: false,
        body: { error: 'not_found', reason: 'missing' },
        headers: { 'Content-Type': 'application/json' },
      },
    };
  }

  const target = existing.nodes[expectedRev];
  if (!target) {
    return {
      store,
      result: {
        status: 409,
        statusText: 'Conflict',
        ok: false,
        body: {
          error: 'conflict',
          reason: `Document delete conflict: revision "${expectedRev}" does not match current "${existing.winningRev}"`,
        },
        headers: { 'Content-Type': 'application/json' },
      },
    };
  }

  const { rev, generation } = computeNextRev(docId, expectedRev, {}, true, author);
  const newSeq = store.updateSeq + 1;
  const tombstone: RevisionNode = {
    rev,
    generation,
    parentRev: expectedRev,
    data: {},
    deleted: true,
    author,
    timestamp: newSeq,
  };

  const updatedTree = recomputeWinner({
    ...existing,
    updateSeq: newSeq,
    nodes: {
      ...existing.nodes,
      [rev]: tombstone,
    },
  });

  return {
    store: {
      updateSeq: newSeq,
      docs: {
        ...store.docs,
        [docId]: updatedTree,
      },
    },
    result: {
      status: 200,
      statusText: 'OK',
      ok: true,
      body: { ok: true, id: docId, rev, _deleted: true },
      headers: {
        'Content-Type': 'application/json',
        ETag: `"${rev}"`,
      },
    },
  };
}

/**
 * Inserts a replicated revision (`new_edits: false` in `_bulk_docs`).
 * Preserves the exact remote `_rev` and attaches it onto the revision tree DAG.
 */
export function insertReplicatedRevision(
  store: MvccStore,
  docId: string,
  revNode: RevisionNode,
): { store: MvccStore; inserted: boolean } {
  const existing = store.docs[docId];
  if (existing && existing.nodes[revNode.rev]) {
    return { store, inserted: false };
  }

  const newSeq = store.updateSeq + 1;
  const mergedNodes: Record<string, RevisionNode> = existing
    ? { ...existing.nodes, [revNode.rev]: revNode }
    : { [revNode.rev]: revNode };

  const baseTree: DocumentTree = existing
    ? { ...existing, nodes: mergedNodes, updateSeq: newSeq }
    : {
        id: docId,
        nodes: mergedNodes,
        winningRev: revNode.rev,
        conflictRevs: [],
        updateSeq: newSeq,
      };

  const recomputed = recomputeWinner(baseTree);

  return {
    inserted: true,
    store: {
      updateSeq: newSeq,
      docs: {
        ...store.docs,
        [docId]: recomputed,
      },
    },
  };
}

/**
 * Resolves a multi-branch conflict the official CouchDB way:
 * 1. Write a new revision on top of the chosen branch (or merged data on winner)
 * 2. Tombstone (`_deleted: true`) every other live conflict leaf
 */
export function resolveDocumentConflict(
  store: MvccStore,
  docId: string,
  chosenParentRev: string,
  mergedData: JsonRecord,
  author = 'resolver',
): { store: MvccStore; winningRev: string; tombstonedRevs: string[] } {
  const tree = store.docs[docId];
  if (!tree) {
    return { store, winningRev: '', tombstonedRevs: [] };
  }

  const liveLeaves = getLeafRevs(tree).filter((n) => !n.deleted);
  const losingLeaves = liveLeaves.filter((n) => n.rev !== chosenParentRev);

  let nextStore = store;
  const tombstonedRevs: string[] = [];

  for (const loser of losingLeaves) {
    const res = deleteDocument(nextStore, docId, loser.rev, author);
    nextStore = res.store;
    if (res.result.ok && typeof res.result.body.rev === 'string') {
      tombstonedRevs.push(res.result.body.rev);
    }
  }

  // Write the merged/chosen update onto chosenParentRev
  const updatedTree = nextStore.docs[docId];
  const { rev, generation } = computeNextRev(
    docId,
    chosenParentRev,
    mergedData,
    false,
    author,
  );
  const newSeq = nextStore.updateSeq + 1;
  const mergedNode: RevisionNode = {
    rev,
    generation,
    parentRev: chosenParentRev,
    data: mergedData,
    deleted: false,
    author,
    timestamp: newSeq,
  };

  const finalTree = recomputeWinner({
    ...updatedTree,
    updateSeq: newSeq,
    nodes: {
      ...updatedTree.nodes,
      [rev]: mergedNode,
    },
  });

  return {
    store: {
      updateSeq: newSeq,
      docs: {
        ...nextStore.docs,
        [docId]: finalTree,
      },
    },
    winningRev: finalTree.winningRev,
    tombstonedRevs,
  };
}
