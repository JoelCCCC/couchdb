import {
  createClusterState,
  executeClusterRead,
  executeClusterWrite,
  toggleClusterNodeHealth,
} from './clusterEngine';
import { fnv1aHex } from './hash';
import {
  createSeededPeerNetwork,
  editDocOnPeer,
  runBidirectionalSync,
  togglePeerOnline,
} from './replicationEngine';
import {
  appendWrite,
  compactDatabase,
  createStorageState,
  getStorageMetrics,
  simulatePowerCrashAndRecover,
} from './storageEngine';
import type { EventCategory, SandboxState, SimEvent } from './types';
import {
  createEmptyViewIndex,
  INITIAL_PRODUCTS,
  queryViewIncremental,
} from './viewEngine';

/**
 * Unified Live Sandbox Engine (Chapter 9 — Q&A Finale).
 * Orchestrates clustering, MVCC, append-only storage, offline edge sync,
 * incremental views, and 5 one-click "Professor Q&A" preset scenarios.
 */

function formatTickTime(tick: number): string {
  const mins = Math.floor(tick / 60)
    .toString()
    .padStart(2, '0');
  const secs = (tick % 60).toString().padStart(2, '0');
  return `00:${mins}:${secs}`;
}

function appendEvent(
  state: SandboxState,
  category: EventCategory,
  title: string,
  detail: string,
): SandboxState {
  const nextTick = state.tick + 1;
  const entry: SimEvent = {
    id: state.nextEventId,
    time: formatTickTime(nextTick),
    category,
    title,
    detail,
  };
  return {
    ...state,
    tick: nextTick,
    nextEventId: state.nextEventId + 1,
    events: [entry, ...state.events].slice(0, 60),
  };
}

export function createSandboxState(): SandboxState {
  let cluster = createClusterState(4, 3, 2, 2, [
    { id: 'couch-1', name: 'couch-node-1', region: 'us-east-1a' },
    { id: 'couch-2', name: 'couch-node-2', region: 'us-east-1b' },
    { id: 'couch-3', name: 'couch-node-3', region: 'us-east-1c' },
  ]);

  let storage = createStorageState();
  const initialKeys = ['patient:104', 'order:42', 'sensor:edge-7'];
  let lastOp = null;

  for (const key of initialKeys) {
    const res = executeClusterWrite(cluster, key, '1');
    cluster = res.state;
    lastOp = res.result;
    storage = appendWrite(storage, key, res.result.rev ?? '1-init00', `Seeded ${key}`, 1024);
  }

  const network = createSeededPeerNetwork();
  const initialQuery = queryViewIncremental(
    createEmptyViewIndex(),
    INITIAL_PRODUCTS,
    { reduce: true, reduceFn: '_sum', group: true },
  );

  return {
    cluster,
    storage,
    network,
    products: [...INITIAL_PRODUCTS],
    viewIndex: initialQuery.indexState,
    events: [
      {
        id: 1,
        time: '00:00:01',
        category: 'HTTP',
        title: 'CouchDB Sandbox Ready',
        detail: '3-node cluster (Q=4, N=3, W=2, R=2), append-only storage, and offline edge tablet initialized.',
      },
    ],
    nextEventId: 2,
    tick: 1,
    lastClusterOp: lastOp,
    activeScenario: null,
  };
}

export function sandboxWriteDoc(
  state: SandboxState,
  docId: string,
  payloadSummary: string,
): SandboxState {
  const cleanId = docId.trim() || 'doc:demo';
  const existingRev = state.storage.docs[cleanId]?.rev;
  const nextGen = existingRev ? (Number.parseInt(existingRev.split('-')[0], 10) || 1) + 1 : 1;

  const writeRes = executeClusterWrite(state.cluster, cleanId, String(nextGen));
  const rev = writeRes.result.rev ?? `${nextGen}-${fnv1aHex(cleanId, 6)}`;
  const nextStorage =
    writeRes.result.httpStatus !== 500
      ? appendWrite(state.storage, cleanId, rev, payloadSummary, 1024)
      : state.storage;

  let next: SandboxState = {
    ...state,
    cluster: writeRes.state,
    storage: nextStorage,
    lastClusterOp: writeRes.result,
  };

  next = appendEvent(
    next,
    'SHARD',
    `PUT /db/${cleanId} → Shard ${writeRes.result.shardId} (${writeRes.result.httpStatus})`,
    `crc32=${writeRes.result.hashHex} via ${writeRes.result.coordinatorId}. ${writeRes.result.message}`,
  );

  if (writeRes.result.httpStatus !== 500) {
    const metrics = getStorageMetrics(nextStorage);
    next = appendEvent(
      next,
      'STORAGE',
      `Appended ${cleanId} (${rev}) to EOF`,
      `Disk ${Math.round(metrics.totalBytes / 1024)} KB (${metrics.fragmentationPercent}% historical blocks).`,
    );
  }

  return next;
}

export function sandboxReadDoc(state: SandboxState, docId: string): SandboxState {
  const cleanId = docId.trim() || 'patient:104';
  const readRes = executeClusterRead(state.cluster, cleanId);
  const next: SandboxState = {
    ...state,
    cluster: readRes.state,
    lastClusterOp: readRes.result,
  };
  return appendEvent(
    next,
    'HTTP',
    `GET /db/${cleanId} → ${readRes.result.httpStatus}`,
    `Coordinator ${readRes.result.coordinatorId} queried Shard ${readRes.result.shardId}. ${readRes.result.message}`,
  );
}

export function sandboxToggleNode(state: SandboxState, nodeId: string): SandboxState {
  const toggled = toggleClusterNodeHealth(state.cluster, nodeId);
  const next: SandboxState = {
    ...state,
    cluster: toggled.state,
  };
  if (toggled.revived) {
    return appendEvent(
      next,
      'SYNC',
      `Revived ${nodeId} — internal shard catch-up complete`,
      `Node rejoined cluster and synced ${toggled.caughtUpDocs} missing shard doc(s) from healthy peers.`,
    );
  }
  return appendEvent(
    next,
    'FAULT',
    `Killed ${nodeId} (simulated node outage)`,
    `Remaining live nodes continue serving requests via masterless routing.`,
  );
}

export function sandboxToggleEdgeOffline(state: SandboxState): SandboxState {
  const nextNet = togglePeerOnline(state.network, 'tablet');
  const isOnline = nextNet.peers.tablet.online;
  return appendEvent(
    { ...state, network: nextNet },
    isOnline ? 'SYNC' : 'FAULT',
    isOnline ? 'Field Tablet Reconnected (Online)' : 'Field Tablet Switched to Airplane Mode (Offline)',
    isOnline
      ? 'Ready to run incremental _changes / _revs_diff / _bulk_docs replication.'
      : 'Edge PouchDB keeps accepting local writes autonomously (CAP: AP).',
  );
}

export function sandboxSyncEdge(state: SandboxState): SandboxState {
  const synced = runBidirectionalSync(state.network, 'tablet', 'cloud');
  let next: SandboxState = { ...state, network: synced.network };

  if (synced.forward.blocked) {
    return appendEvent(next, 'FAULT', 'Replication Paused (Offline)', synced.forward.reason ?? 'Peer offline.');
  }

  const totalTransferred =
    synced.forward.transferredRevs.length + synced.backward.transferredRevs.length;
  const conflicts = Array.from(
    new Set([...synced.forward.conflictsDetected, ...synced.backward.conflictsDetected]),
  );

  next = appendEvent(
    next,
    'SYNC',
    `Bidirectional Sync: Tablet ↔ Cloud (${totalTransferred} rev(s))`,
    `Ran GET /_changes → POST /_revs_diff → POST /_bulk_docs → PUT /_local checkpoint.`,
  );

  if (conflicts.length > 0) {
    const winner = synced.network.peers.cloud.store.docs[conflicts[0]]?.winningRev;
    next = appendEvent(
      next,
      'CONFLICT',
      `Deterministic Conflict Preserved on ${conflicts.join(', ')}`,
      `Both Cloud & Tablet independently selected winner ${winner} while retaining losing branch in _conflicts.`,
    );
  }

  return next;
}

export function sandboxCompact(state: SandboxState): SandboxState {
  const { state: compacted, stats } = compactDatabase(state.storage);
  return appendEvent(
    { ...state, storage: compacted },
    'STORAGE',
    `Compaction Complete — Reclaimed ${stats.reclaimedPercent}% Disk`,
    `Removed ${stats.blocksRemoved} historical block(s): ${(stats.bytesBefore / 1024).toFixed(1)} KB → ${(stats.bytesAfter / 1024).toFixed(1)} KB.`,
  );
}

export function sandboxAddProductAndQueryView(state: SandboxState): SandboxState {
  const nextSeq = state.products.reduce((m, p) => Math.max(m, p.seq), 0) + 1;
  const newId = `prod:${100 + nextSeq}`;
  const newProduct = {
    _id: newId,
    _rev: `1-${fnv1aHex(newId, 6)}`,
    seq: nextSeq,
    name: `Single Origin Lot #${nextSeq}`,
    category: 'coffee',
    price: 22,
    stock: 30,
    active: true,
  };
  const nextProducts = [...state.products, newProduct];
  const res = queryViewIncremental(state.viewIndex, nextProducts, {
    reduce: true,
    reduceFn: '_sum',
    group: true,
  });

  return appendEvent(
    {
      ...state,
      products: nextProducts,
      viewIndex: res.indexState,
    },
    'VIEW',
    `Incremental View Query — Mapped ${res.reindexedDocIds.length} doc, Cached ${res.skippedCachedDocIds.length}`,
    `Added ${newId} (seq ${nextSeq}); B-Tree updated in O(1) delta without rescanning existing documents.`,
  );
}

export interface PresetScenarioInfo {
  id: string;
  question: string;
  badge: string;
}

export const PROFESSOR_QA_SCENARIOS: PresetScenarioInfo[] = [
  {
    id: 'offline-conflict',
    question: 'What if an edge client edits offline and conflicts with the cloud?',
    badge: 'Sync + Conflict',
  },
  {
    id: 'node-crash-write',
    question: 'What happens if a cluster node crashes mid-write?',
    badge: 'Fault Tolerance',
  },
  {
    id: 'disk-bloat-compact',
    question: 'Does append-only storage fill up the disk forever?',
    badge: 'Compaction',
  },
  {
    id: 'masterless-scale',
    question: 'How does CouchDB scale writes without a master node?',
    badge: 'Sharding Q/N',
  },
  {
    id: 'mvcc-no-locks',
    question: 'Why doesn’t CouchDB lock rows during concurrent edits?',
    badge: 'MVCC 409',
  },
];

export function runProfessorScenario(
  baseState: SandboxState,
  scenarioId: string,
): SandboxState {
  let state = createSandboxState();
  state.activeScenario = scenarioId;

  if (scenarioId === 'offline-conflict') {
    state = sandboxToggleEdgeOffline(state);
    // Diverging edits while partitioned
    const edgeEdit = editDocOnPeer(state.network, 'tablet', 'patient:104', {
      dosageMg: 75,
      notes: 'Field medic raised dosage offline',
    });
    const cloudEdit = editDocOnPeer(edgeEdit.network, 'cloud', 'patient:104', {
      dosageMg: 60,
      notes: 'HQ doctor updated dosage in cloud',
    });
    state = { ...state, network: cloudEdit.network };
    state = appendEvent(
      state,
      'MVCC',
      'Diverging Offline Edits on patient:104',
      `Tablet wrote ${edgeEdit.newRev} (75mg) while Cloud wrote ${cloudEdit.newRev} (60mg) during partition.`,
    );
    state = sandboxToggleEdgeOffline(state);
    state = sandboxSyncEdge(state);
    return state;
  }

  if (scenarioId === 'node-crash-write') {
    state = sandboxToggleNode(state, 'couch-2');
    state = sandboxWriteDoc(state, 'order:emergency', 'Written with couch-2 offline');
    const crashedStorage = simulatePowerCrashAndRecover(state.storage, 'order:interrupted');
    state = appendEvent(
      { ...state, storage: crashedStorage },
      'STORAGE',
      'Simulated Mid-Write Power Loss → Instant Backward Header Recovery',
      `Discarded corrupted partial tail block; restored intact Header #${crashedStorage.commitCount} with zero data loss.`,
    );
    state = sandboxToggleNode(state, 'couch-2');
    return state;
  }

  if (scenarioId === 'disk-bloat-compact') {
    for (let i = 1; i <= 5; i++) {
      state = sandboxWriteDoc(state, 'order:42', `Revision update #${i}`);
    }
    state = sandboxCompact(state);
    return state;
  }

  if (scenarioId === 'masterless-scale') {
    const keys = ['user:alice', 'user:bob', 'invoice:77', 'telemetry:9', 'cart:501'];
    for (const k of keys) {
      state = sandboxWriteDoc(state, k, `Masterless write for ${k}`);
    }
    return state;
  }

  if (scenarioId === 'mvcc-no-locks') {
    state = appendEvent(
      state,
      'MVCC',
      'Alice & Bob both GET /db/order:42 (rev 1-xxx) — Zero Read Locks',
      'Both clients receive immutable snapshot rev 1-xxx simultaneously.',
    );
    state = sandboxWriteDoc(state, 'order:42', 'Alice commits status=paid');
    state = appendEvent(
      state,
      'CONFLICT',
      'Bob PUTs stale rev 1-xxx → HTTP 409 Conflict (Lock-Free)',
      'CouchDB rejects Bob’s stale token immediately without blocking readers or writers. Bob refetches latest _rev and retries cleanly.',
    );
    state = sandboxWriteDoc(state, 'order:42', 'Bob refetches latest _rev and commits cleanly');
    return state;
  }

  return baseState;
}
