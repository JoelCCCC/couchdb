import { crc32, fnv1aHex, toHex8 } from './hash';
import type { ClusterNode, ClusterOpResult, ClusterState, ShardRange } from './types';

/**
 * Pure TypeScript simulation of Apache CouchDB 2.x/3.x Clustering:
 * - Consistent hash ring (`0x00000000`..`0xffffffff`) partitioned into `Q` shards.
 * - Each shard is replicated `N` times onto distinct nodes.
 * - Any live node can serve as stateless coordinator (masterless / peer-to-peer).
 * - Tunable quorum: writes require `W` replica ACKs; reads require `R` responses.
 * - Strong read-after-write overlap holds when `R + W > N`.
 */

const DEFAULT_NODE_SPECS = [
  { id: 'couch-1', name: 'couch-node-1', region: 'us-east-1a' },
  { id: 'couch-2', name: 'couch-node-2', region: 'us-east-1b' },
  { id: 'couch-3', name: 'couch-node-3', region: 'us-east-1c' },
  { id: 'couch-4', name: 'couch-node-4', region: 'us-east-1d' },
];

export const MAX_RING = 0xffffffff;

export function buildShardRanges(q: number, n: number, nodeIds: string[]): ShardRange[] {
  const safeQ = Math.max(1, Math.min(16, Math.floor(q)));
  const safeN = Math.max(1, Math.min(nodeIds.length, Math.floor(n)));
  const span = Math.floor((MAX_RING + 1) / safeQ);

  const shards: ShardRange[] = [];
  for (let i = 0; i < safeQ; i++) {
    const startInt = i * span;
    const endInt = i === safeQ - 1 ? MAX_RING : (i + 1) * span - 1;
    const replicaNodeIds: string[] = [];
    for (let r = 0; r < safeN; r++) {
      replicaNodeIds.push(nodeIds[(i + r) % nodeIds.length]);
    }
    shards.push({
      shardId: i,
      startHex: toHex8(startInt),
      endHex: toHex8(endInt),
      startInt,
      endInt,
      replicaNodeIds,
    });
  }
  return shards;
}

export function createClusterState(
  q = 4,
  n = 3,
  w = 2,
  r = 2,
  nodeSpecs = DEFAULT_NODE_SPECS,
): ClusterState {
  const clampedN = Math.max(1, Math.min(nodeSpecs.length, n));
  const clampedW = Math.max(1, Math.min(clampedN, w));
  const clampedR = Math.max(1, Math.min(clampedN, r));

  const nodes: ClusterNode[] = nodeSpecs.map((spec) => ({
    id: spec.id,
    name: spec.name,
    region: spec.region,
    alive: true,
    storedDocs: {},
    pendingCatchup: 0,
  }));

  const shards = buildShardRanges(
    q,
    clampedN,
    nodes.map((nd) => nd.id),
  );

  return {
    q,
    n: clampedN,
    w: clampedW,
    r: clampedR,
    nodes,
    shards,
    coordinatorCursor: 0,
  };
}

export function reconfigureCluster(
  state: ClusterState,
  next: { q?: number; n?: number; w?: number; r?: number },
): ClusterState {
  const q = next.q ?? state.q;
  const n = Math.max(1, Math.min(state.nodes.length, next.n ?? state.n));
  const w = Math.max(1, Math.min(n, next.w ?? state.w));
  const r = Math.max(1, Math.min(n, next.r ?? state.r));
  const shards = buildShardRanges(
    q,
    n,
    state.nodes.map((nd) => nd.id),
  );

  return {
    ...state,
    q,
    n,
    w,
    r,
    shards,
  };
}

export function routeKeyToShard(
  state: ClusterState,
  docId: string,
): { hashInt: number; hashHex: string; hashFraction: number; shard: ShardRange } {
  const hashInt = crc32(docId);
  const hashHex = toHex8(hashInt);
  const hashFraction = hashInt / (MAX_RING + 1);
  const shard =
    state.shards.find((s) => hashInt >= s.startInt && hashInt <= s.endInt) ??
    state.shards[state.shards.length - 1];

  return { hashInt, hashHex, hashFraction, shard };
}

export function isStrongQuorum(r: number, w: number, n: number): boolean {
  return r + w > n;
}

function pickCoordinator(state: ClusterState): { coordinator: ClusterNode | null; nextCursor: number } {
  const total = state.nodes.length;
  for (let offset = 0; offset < total; offset++) {
    const idx = (state.coordinatorCursor + offset) % total;
    if (state.nodes[idx].alive) {
      return {
        coordinator: state.nodes[idx],
        nextCursor: (idx + 1) % total,
      };
    }
  }
  return { coordinator: null, nextCursor: state.coordinatorCursor };
}

export function executeClusterWrite(
  state: ClusterState,
  docId: string,
  versionLabel = '1',
): { state: ClusterState; result: ClusterOpResult } {
  const { hashHex, hashFraction, shard } = routeKeyToShard(state, docId);
  const { coordinator, nextCursor } = pickCoordinator(state);
  const strongConsistency = isStrongQuorum(state.r, state.w, state.n);
  const shardRange = `${shard.startHex}..${shard.endHex}`;

  if (!coordinator) {
    return {
      state,
      result: {
        op: 'PUT',
        docId,
        hashHex,
        hashFraction,
        shardId: shard.shardId,
        shardRange,
        coordinatorId: 'none',
        targetNodeIds: shard.replicaNodeIds,
        respondedNodeIds: [],
        failedNodeIds: shard.replicaNodeIds,
        requiredQuorum: state.w,
        quorumMet: false,
        strongConsistency,
        httpStatus: 500,
        message: 'All cluster nodes are offline — no coordinator available.',
      },
    };
  }

  const respondedNodeIds: string[] = [];
  const failedNodeIds: string[] = [];

  for (const nodeId of shard.replicaNodeIds) {
    const node = state.nodes.find((nd) => nd.id === nodeId);
    if (node && node.alive) {
      respondedNodeIds.push(nodeId);
    } else {
      failedNodeIds.push(nodeId);
    }
  }

  const rev = `${versionLabel}-${fnv1aHex(`${docId}|${versionLabel}|${shard.shardId}`, 6)}`;
  const quorumMet = respondedNodeIds.length >= state.w;

  // In CouchDB (AP / Dynamo model), live shard holders still accept writes (202 Accepted)
  // even when quorum W is not fully met, as long as >= 1 replica is reachable!
  const anyReplicaAlive = respondedNodeIds.length > 0;
  const nextNodes = state.nodes.map((node) => {
    if (!shard.replicaNodeIds.includes(node.id)) {
      return node;
    }
    if (node.alive) {
      return {
        ...node,
        storedDocs: {
          ...node.storedDocs,
          [docId]: { rev, shardId: shard.shardId, stale: false },
        },
      };
    }
    return {
      ...node,
      pendingCatchup: node.pendingCatchup + 1,
    };
  });

  const httpStatus: 201 | 202 | 500 = quorumMet ? 201 : anyReplicaAlive ? 202 : 500;
  const message = quorumMet
    ? `201 Created — ${respondedNodeIds.length}/${state.n} replicas acknowledged (W=${state.w} quorum met).`
    : anyReplicaAlive
      ? `202 Accepted — ${respondedNodeIds.length}/${state.n} replica wrote locally (below W=${state.w}); downed nodes queued for internal replication.`
      : `500 Internal Error — 0/${state.n} replicas reachable for Shard ${shard.shardId}.`;

  return {
    state: {
      ...state,
      nodes: nextNodes,
      coordinatorCursor: nextCursor,
    },
    result: {
      op: 'PUT',
      docId,
      hashHex,
      hashFraction,
      shardId: shard.shardId,
      shardRange,
      coordinatorId: coordinator.id,
      targetNodeIds: shard.replicaNodeIds,
      respondedNodeIds,
      failedNodeIds,
      requiredQuorum: state.w,
      quorumMet,
      strongConsistency,
      httpStatus,
      message,
      rev: anyReplicaAlive ? rev : undefined,
    },
  };
}

export function executeClusterRead(
  state: ClusterState,
  docId: string,
): { state: ClusterState; result: ClusterOpResult } {
  const { hashHex, hashFraction, shard } = routeKeyToShard(state, docId);
  const { coordinator, nextCursor } = pickCoordinator(state);
  const strongConsistency = isStrongQuorum(state.r, state.w, state.n);
  const shardRange = `${shard.startHex}..${shard.endHex}`;

  if (!coordinator) {
    return {
      state,
      result: {
        op: 'GET',
        docId,
        hashHex,
        hashFraction,
        shardId: shard.shardId,
        shardRange,
        coordinatorId: 'none',
        targetNodeIds: shard.replicaNodeIds,
        respondedNodeIds: [],
        failedNodeIds: shard.replicaNodeIds,
        requiredQuorum: state.r,
        quorumMet: false,
        strongConsistency,
        httpStatus: 500,
        message: 'All nodes are offline — cannot coordinate read.',
      },
    };
  }

  const respondedNodeIds: string[] = [];
  const failedNodeIds: string[] = [];
  let foundRev: string | undefined;

  for (const nodeId of shard.replicaNodeIds) {
    const node = state.nodes.find((nd) => nd.id === nodeId);
    if (node && node.alive) {
      respondedNodeIds.push(nodeId);
      const entry = node.storedDocs[docId];
      if (entry && (!foundRev || entry.rev > foundRev)) {
        foundRev = entry.rev;
      }
    } else {
      failedNodeIds.push(nodeId);
    }
  }

  const quorumMet = respondedNodeIds.length >= state.r;
  const httpStatus: 200 | 404 | 500 =
    respondedNodeIds.length === 0 ? 500 : foundRev ? 200 : 404;

  const message =
    respondedNodeIds.length === 0
      ? `500 Error — 0/${state.n} replicas online for Shard ${shard.shardId}.`
      : foundRev
        ? quorumMet
          ? `200 OK — ${respondedNodeIds.length}/${state.n} replicas responded (R=${state.r} quorum met, rev ${foundRev}).`
          : `200 OK (Degraded) — only ${respondedNodeIds.length}/${state.n} replica responded (R=${state.r} not met; potential stale read).`
        : `404 Not Found — document "${docId}" does not exist on Shard ${shard.shardId}.`;

  return {
    state: {
      ...state,
      coordinatorCursor: nextCursor,
    },
    result: {
      op: 'GET',
      docId,
      hashHex,
      hashFraction,
      shardId: shard.shardId,
      shardRange,
      coordinatorId: coordinator.id,
      targetNodeIds: shard.replicaNodeIds,
      respondedNodeIds,
      failedNodeIds,
      requiredQuorum: state.r,
      quorumMet,
      strongConsistency,
      httpStatus,
      message,
      rev: foundRev,
    },
  };
}

export function toggleClusterNodeHealth(
  state: ClusterState,
  nodeId: string,
): { state: ClusterState; revived: boolean; caughtUpDocs: number } {
  const target = state.nodes.find((nd) => nd.id === nodeId);
  if (!target) {
    return { state, revived: false, caughtUpDocs: 0 };
  }

  const revived = !target.alive;
  if (!revived) {
    return {
      state: {
        ...state,
        nodes: state.nodes.map((nd) =>
          nd.id === nodeId ? { ...nd, alive: false } : nd,
        ),
      },
      revived: false,
      caughtUpDocs: 0,
    };
  }

  // On revive: run internal cluster replication catch-up from healthy sibling replicas
  const mergedDocs = { ...target.storedDocs };
  let caughtUpDocs = 0;

  for (const shard of state.shards) {
    if (!shard.replicaNodeIds.includes(nodeId)) continue;
    for (const peerId of shard.replicaNodeIds) {
      if (peerId === nodeId) continue;
      const peer = state.nodes.find((nd) => nd.id === peerId && nd.alive);
      if (!peer) continue;
      for (const [docId, meta] of Object.entries(peer.storedDocs)) {
        if (meta.shardId !== shard.shardId) continue;
        if (!mergedDocs[docId] || mergedDocs[docId].rev !== meta.rev) {
          mergedDocs[docId] = { ...meta, stale: false };
          caughtUpDocs++;
        }
      }
    }
  }

  return {
    state: {
      ...state,
      nodes: state.nodes.map((nd) =>
        nd.id === nodeId
          ? { ...nd, alive: true, storedDocs: mergedDocs, pendingCatchup: 0 }
          : nd,
      ),
    },
    revived: true,
    caughtUpDocs,
  };
}
