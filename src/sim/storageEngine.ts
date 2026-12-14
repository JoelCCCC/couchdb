import type { CompactionStats, ReadTrace, StorageBlock, StorageState } from './types';

/**
 * Pure TypeScript simulation of Apache CouchDB's Append-Only B-Tree Storage Engine.
 *
 * Authentic CouchDB disk mechanics:
 * - Every write appends new Leaf + Copy-on-Write Branch/Root + Footer Header at EOF.
 * - Existing disk blocks are NEVER mutated in place (readers on old snapshots never block).
 * - Crash-only recovery: an incomplete partial write at EOF is safely ignored by
 *   scanning backward for the last valid checksummed Footer Header.
 * - Compaction copies only currently reachable (live) blocks into a fresh `.couch` file
 *   and atomically swaps it, reclaiming historical/orphaned disk space.
 */

export function createStorageState(): StorageState {
  return {
    blocks: [],
    nextBlockId: 1,
    totalBytesWritten: 0,
    liveHeaderBlockId: null,
    commitCount: 0,
    compactionCount: 0,
    docs: {},
    lastCrashRecovery: null,
  };
}

function recomputeLiveFlags(
  blocks: StorageBlock[],
  liveHeaderBlockId: number | null,
): StorageBlock[] {
  const reachable = new Set<number>();
  if (liveHeaderBlockId !== null) {
    const byId = new Map(blocks.map((b) => [b.blockId, b]));
    const stack: number[] = [liveHeaderBlockId];
    while (stack.length > 0) {
      const currentId = stack.pop()!;
      if (reachable.has(currentId)) continue;
      const block = byId.get(currentId);
      if (!block || !block.valid) continue;
      reachable.add(currentId);
      for (const childId of block.childBlockIds) {
        stack.push(childId);
      }
    }
  }

  return blocks.map((b) => ({
    ...b,
    live: reachable.has(b.blockId),
  }));
}

export function appendWrite(
  state: StorageState,
  docId: string,
  rev: string,
  summary: string,
  payloadBytes = 1024,
): StorageState {
  const nextCommit = state.commitCount + 1;
  let offset = state.totalBytesWritten;
  let nextId = state.nextBlockId;

  // 1. Append Leaf Block (document body + rev)
  const leafId = nextId++;
  const leafBlock: StorageBlock = {
    blockId: leafId,
    offsetBytes: offset,
    sizeBytes: payloadBytes,
    kind: 'leaf',
    label: `${docId} (${rev})`,
    docId,
    rev,
    childBlockIds: [],
    live: true,
    valid: true,
    generation: nextCommit,
  };
  offset += payloadBytes;

  // Updated live doc map
  const nextDocs = {
    ...state.docs,
    [docId]: { rev, leafBlockId: leafId, summary },
  };

  // Partition live leaves into up to 2 Copy-on-Write B-Tree branch nodes
  const allDocIds = Object.keys(nextDocs).sort();
  const mid = Math.ceil(allDocIds.length / 2);
  const leftLeafIds = allDocIds.slice(0, mid).map((id) => nextDocs[id].leafBlockId);
  const rightLeafIds = allDocIds.slice(mid).map((id) => nextDocs[id].leafBlockId);

  const appended: StorageBlock[] = [leafBlock];
  const branchIds: number[] = [];

  // 2. Append Copy-on-Write Branch Node(s)
  const branchSize = 512;
  if (leftLeafIds.length > 0) {
    const leftBranchId = nextId++;
    appended.push({
      blockId: leftBranchId,
      offsetBytes: offset,
      sizeBytes: branchSize,
      kind: 'branch',
      label: `B-Tree Branch A [${allDocIds[0]}..${allDocIds[mid - 1]}]`,
      childBlockIds: leftLeafIds,
      live: true,
      valid: true,
      generation: nextCommit,
    });
    branchIds.push(leftBranchId);
    offset += branchSize;
  }

  if (rightLeafIds.length > 0) {
    const rightBranchId = nextId++;
    appended.push({
      blockId: rightBranchId,
      offsetBytes: offset,
      sizeBytes: branchSize,
      kind: 'branch',
      label: `B-Tree Branch B [${allDocIds[mid]}..${allDocIds[allDocIds.length - 1]}]`,
      childBlockIds: rightLeafIds,
      live: true,
      valid: true,
      generation: nextCommit,
    });
    branchIds.push(rightBranchId);
    offset += branchSize;
  }

  // 3. Append New Root Node pointing to current branches
  const rootId = nextId++;
  const rootSize = 256;
  appended.push({
    blockId: rootId,
    offsetBytes: offset,
    sizeBytes: rootSize,
    kind: 'root',
    label: `Root v${nextCommit}`,
    childBlockIds: branchIds,
    live: true,
    valid: true,
    generation: nextCommit,
  });
  offset += rootSize;

  // 4. Append Checksummed Footer Header (atomic commit point)
  const headerId = nextId++;
  const headerSize = 256;
  appended.push({
    blockId: headerId,
    offsetBytes: offset,
    sizeBytes: headerSize,
    kind: 'header',
    label: `Header #${nextCommit}`,
    childBlockIds: [rootId],
    live: true,
    valid: true,
    generation: nextCommit,
  });
  offset += headerSize;

  const combined = recomputeLiveFlags([...state.blocks, ...appended], headerId);

  return {
    ...state,
    blocks: combined,
    nextBlockId: nextId,
    totalBytesWritten: offset,
    liveHeaderBlockId: headerId,
    commitCount: nextCommit,
    docs: nextDocs,
    lastCrashRecovery: null,
  };
}

export function traceRead(state: StorageState, docId: string): ReadTrace {
  if (state.liveHeaderBlockId === null || !state.docs[docId]) {
    return {
      found: false,
      docId,
      visitedBlockIds: [],
      hops: 0,
    };
  }

  const byId = new Map(state.blocks.map((b) => [b.blockId, b]));
  const targetLeafId = state.docs[docId].leafBlockId;
  const visited: number[] = [];

  const header = byId.get(state.liveHeaderBlockId);
  if (!header) {
    return { found: false, docId, visitedBlockIds: [], hops: 0 };
  }
  visited.push(header.blockId);

  const rootId = header.childBlockIds[0];
  const root = rootId !== undefined ? byId.get(rootId) : undefined;
  if (!root) {
    return { found: false, docId, visitedBlockIds: visited, hops: visited.length };
  }
  visited.push(root.blockId);

  for (const branchId of root.childBlockIds) {
    const branch = byId.get(branchId);
    if (branch && branch.childBlockIds.includes(targetLeafId)) {
      visited.push(branch.blockId);
      visited.push(targetLeafId);
      return {
        found: true,
        docId,
        rev: state.docs[docId].rev,
        visitedBlockIds: visited,
        hops: visited.length,
      };
    }
  }

  return {
    found: false,
    docId,
    visitedBlockIds: visited,
    hops: visited.length,
  };
}

/**
 * Simulates a mid-write power loss: writes a partial corrupted leaf block at EOF
 * without a valid checksummed Footer Header, then runs CouchDB's backward header scan.
 */
export function simulatePowerCrashAndRecover(
  state: StorageState,
  interruptedDocId = 'order:999',
): StorageState {
  const corruptId = state.nextBlockId;
  const corruptSize = 384;
  const corruptBlock: StorageBlock = {
    blockId: corruptId,
    offsetBytes: state.totalBytesWritten,
    sizeBytes: corruptSize,
    kind: 'corrupt',
    label: `PARTIAL WRITE (${interruptedDocId}) — NO HEADER`,
    docId: interruptedDocId,
    childBlockIds: [],
    live: false,
    valid: false,
    generation: state.commitCount + 1,
  };

  const withCrash = [...state.blocks, corruptBlock];

  // Backward scan from EOF to find the last valid Footer Header
  let recoveredHeaderId: number | null = null;
  const discarded: number[] = [];
  for (let i = withCrash.length - 1; i >= 0; i--) {
    const blk = withCrash[i];
    if (blk.kind === 'header' && blk.valid) {
      recoveredHeaderId = blk.blockId;
      break;
    }
    if (!blk.valid) {
      discarded.push(blk.blockId);
    }
  }

  const flagged = recomputeLiveFlags(withCrash, recoveredHeaderId);

  return {
    ...state,
    blocks: flagged,
    nextBlockId: corruptId + 1,
    totalBytesWritten: state.totalBytesWritten + corruptSize,
    liveHeaderBlockId: recoveredHeaderId,
    lastCrashRecovery: {
      discardedBlocks: discarded,
      recoveredHeaderId,
    },
  };
}

/**
 * Compacts the `.couch` file by copying ONLY currently reachable live blocks into a
 * fresh file and atomically swapping pointers. All dead/historical/corrupt blocks vanish.
 */
export function compactDatabase(state: StorageState): {
  state: StorageState;
  stats: CompactionStats;
} {
  const bytesBefore = state.totalBytesWritten;
  const liveBlocks = state.blocks.filter((b) => b.live && b.valid);
  const blocksRemoved = state.blocks.length - liveBlocks.length;

  let offset = 0;
  const compactedBlocks = liveBlocks.map((blk) => {
    const moved: StorageBlock = {
      ...blk,
      offsetBytes: offset,
    };
    offset += blk.sizeBytes;
    return moved;
  });

  const bytesAfter = offset;
  const reclaimedPercent =
    bytesBefore > 0
      ? Math.round(((bytesBefore - bytesAfter) / bytesBefore) * 100)
      : 0;

  return {
    state: {
      ...state,
      blocks: compactedBlocks,
      totalBytesWritten: bytesAfter,
      compactionCount: state.compactionCount + 1,
      lastCrashRecovery: null,
    },
    stats: {
      bytesBefore,
      bytesAfter,
      blocksRemoved,
      reclaimedPercent,
    },
  };
}

export function getStorageMetrics(state: StorageState): {
  totalBytes: number;
  liveBytes: number;
  deadBytes: number;
  fragmentationPercent: number;
  liveBlockCount: number;
  deadBlockCount: number;
} {
  let liveBytes = 0;
  let deadBytes = 0;
  let liveBlockCount = 0;
  let deadBlockCount = 0;

  for (const blk of state.blocks) {
    if (blk.live && blk.valid) {
      liveBytes += blk.sizeBytes;
      liveBlockCount++;
    } else {
      deadBytes += blk.sizeBytes;
      deadBlockCount++;
    }
  }

  const totalBytes = liveBytes + deadBytes;
  const fragmentationPercent =
    totalBytes > 0 ? Math.round((deadBytes / totalBytes) * 100) : 0;

  return {
    totalBytes,
    liveBytes,
    deadBytes,
    fragmentationPercent,
    liveBlockCount,
    deadBlockCount,
  };
}
