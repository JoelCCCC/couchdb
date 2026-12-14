import {
  createMvccStore,
  insertReplicatedRevision,
  putDocument,
  resolveDocumentConflict,
} from './mvccEngine';
import type {
  JsonRecord,
  PeerDatabase,
  PeerNetworkState,
  ReplicationRunResult,
  ReplicationStepTrace,
  RevisionNode,
} from './types';

/**
 * Pure TypeScript simulation of Apache CouchDB's Multi-Master Offline-First Replication Protocol.
 *
 * Authentic 4-step CouchDB HTTP Replication Handshake:
 * 1. GET /_changes?since=<checkpoint>       -> Ask source for updates since last checkpoint
 * 2. POST /_revs_diff                       -> Ask target which revisions it is missing
 * 3. POST /_bulk_docs (new_edits: false)    -> Push missing revision branches into target DAG
 * 4. PUT /_local/<replication_id>           -> Persist new checkpoint so future syncs resume incrementally
 */

function createPeer(
  id: string,
  name: string,
  role: PeerDatabase['role'],
): PeerDatabase {
  return {
    id,
    name,
    role,
    online: true,
    store: createMvccStore(),
    changes: [],
    checkpoints: {},
  };
}

export function createSeededPeerNetwork(): PeerNetworkState {
  const initialDoc: JsonRecord = {
    patient: 'Maya Lin',
    dosageMg: 50,
    status: 'Stable',
    notes: 'Initial clinic intake',
  };

  // Seed cloud first, then replicate initial doc to clinic & tablet so all 3 share exact rev 1-xxx
  let cloud = createPeer('cloud', 'Cloud HQ (CouchDB)', 'cloud');
  const seeded = putDocument(cloud.store, 'patient:104', initialDoc, {
    author: 'cloud',
    timestamp: 1,
  });
  cloud = {
    ...cloud,
    store: seeded.store,
    changes: [
      {
        seq: 1,
        docId: 'patient:104',
        rev: seeded.store.docs['patient:104'].winningRev,
        deleted: false,
      },
    ],
  };

  let network: PeerNetworkState = {
    peers: {
      cloud,
      clinic: createPeer('clinic', 'Rural Clinic Laptop', 'laptop'),
      tablet: createPeer('tablet', 'Field Medic Tablet (PouchDB)', 'tablet'),
    },
    lastRun: null,
  };

  // Synchronize initial state to clinic & tablet
  network = runOneWayReplication(network, 'cloud', 'clinic').network;
  network = runOneWayReplication(network, 'cloud', 'tablet').network;

  return {
    ...network,
    lastRun: null,
  };
}

export function togglePeerOnline(
  network: PeerNetworkState,
  peerId: string,
): PeerNetworkState {
  const peer = network.peers[peerId];
  if (!peer) return network;
  return {
    ...network,
    peers: {
      ...network.peers,
      [peerId]: {
        ...peer,
        online: !peer.online,
      },
    },
  };
}

export function editDocOnPeer(
  network: PeerNetworkState,
  peerId: string,
  docId: string,
  patch: JsonRecord,
): { network: PeerNetworkState; newRev: string | null } {
  const peer = network.peers[peerId];
  if (!peer) return { network, newRev: null };

  const existingTree = peer.store.docs[docId];
  const currentWinner = existingTree
    ? existingTree.nodes[existingTree.winningRev]
    : null;
  const mergedData: JsonRecord = currentWinner
    ? { ...currentWinner.data, ...patch }
    : { ...patch };

  const putRes = putDocument(peer.store, docId, mergedData, {
    expectedRev: currentWinner?.rev,
    author: peerId,
    timestamp: peer.store.updateSeq + 1,
  });

  if (!putRes.result.ok) {
    return { network, newRev: null };
  }

  const updatedTree = putRes.store.docs[docId];
  const newRev = updatedTree.winningRev;
  const newEntry = {
    seq: putRes.store.updateSeq,
    docId,
    rev: newRev,
    deleted: false,
  };

  return {
    newRev,
    network: {
      ...network,
      peers: {
        ...network.peers,
        [peerId]: {
          ...peer,
          store: putRes.store,
          changes: [...peer.changes, newEntry],
        },
      },
    },
  };
}

function getAllRevsInOrder(peer: PeerDatabase, docId: string): RevisionNode[] {
  const tree = peer.store.docs[docId];
  if (!tree) return [];
  return Object.values(tree.nodes).sort((a, b) => a.generation - b.generation);
}

export function runOneWayReplication(
  network: PeerNetworkState,
  sourceId: string,
  targetId: string,
): { network: PeerNetworkState; result: ReplicationRunResult } {
  const source = network.peers[sourceId];
  const target = network.peers[targetId];

  if (!source || !target) {
    const blocked: ReplicationRunResult = {
      sourceId,
      targetId,
      blocked: true,
      reason: 'Unknown peer.',
      transferredRevs: [],
      conflictsDetected: [],
      steps: [],
    };
    return { network: { ...network, lastRun: blocked }, result: blocked };
  }

  if (!source.online || !target.online) {
    const offlineName = !source.online ? source.name : target.name;
    const blocked: ReplicationRunResult = {
      sourceId,
      targetId,
      blocked: true,
      reason: `${offlineName} is OFFLINE (Airplane Mode). Local writes remain safe; sync will resume automatically when reconnected.`,
      transferredRevs: [],
      conflictsDetected: [],
      steps: [],
    };
    return { network: { ...network, lastRun: blocked }, result: blocked };
  }

  const checkpointKey = `${sourceId}->${targetId}`;
  const sinceSeq = source.checkpoints[checkpointKey] ?? 0;

  // Step 1: GET /_changes?since=<sinceSeq>
  const deltaChanges = source.changes.filter((c) => c.seq > sinceSeq);
  const candidateDocIds = Array.from(new Set(deltaChanges.map((c) => c.docId)));

  // Step 2: POST /_revs_diff (ask target which revisions it lacks)
  const missingRevs: Array<{ docId: string; node: RevisionNode }> = [];
  for (const docId of candidateDocIds) {
    const sourceNodes = getAllRevsInOrder(source, docId);
    const targetTree = target.store.docs[docId];
    for (const node of sourceNodes) {
      if (!targetTree || !targetTree.nodes[node.rev]) {
        missingRevs.push({ docId, node });
      }
    }
  }

  // Step 3: POST /_bulk_docs (new_edits: false)
  let nextTargetStore = target.store;
  const nextTargetChanges = [...target.changes];
  const transferredRevs: Array<{ docId: string; rev: string }> = [];

  for (const { docId, node } of missingRevs) {
    const inserted = insertReplicatedRevision(nextTargetStore, docId, node);
    if (inserted.inserted) {
      nextTargetStore = inserted.store;
      transferredRevs.push({ docId, rev: node.rev });
      nextTargetChanges.push({
        seq: nextTargetStore.updateSeq,
        docId,
        rev: node.rev,
        deleted: node.deleted,
      });
    }
  }

  // Detect any live conflicts on target after replication
  const conflictsDetected = Object.values(nextTargetStore.docs)
    .filter((tree) => tree.conflictRevs.length > 0)
    .map((tree) => tree.id);

  // Step 4: PUT /_local/<checkpoint>
  const newCheckpointSeq = source.store.updateSeq;

  const steps: ReplicationStepTrace[] = [
    {
      stage: 'CHANGES',
      method: 'GET',
      endpoint: `/${sourceId}/_changes?since=${sinceSeq}`,
      summary: `Found ${deltaChanges.length} new change(s) since seq ${sinceSeq}`,
      detail:
        deltaChanges.length > 0
          ? deltaChanges.map((c) => `${c.docId}@${c.rev}`).join(', ')
          : 'Up to date — zero delta changes.',
    },
    {
      stage: 'REVS_DIFF',
      method: 'POST',
      endpoint: `/${targetId}/_revs_diff`,
      summary: `Target is missing ${missingRevs.length} revision(s)`,
      detail:
        missingRevs.length > 0
          ? missingRevs.map((m) => `${m.docId}:${m.node.rev}`).join(', ')
          : 'Target already holds all revisions.',
    },
    {
      stage: 'BULK_DOCS',
      method: 'POST',
      endpoint: `/${targetId}/_bulk_docs {"new_edits":false}`,
      summary: `Pushed ${transferredRevs.length} revision(s) into target DAG`,
      detail:
        conflictsDetected.length > 0
          ? `Conflict branches preserved on: ${conflictsDetected.join(', ')} (deterministic winner picked).`
          : 'Clean fast-forward merge with zero conflicts.',
    },
    {
      stage: 'CHECKPOINT',
      method: 'PUT',
      endpoint: `/_local/repl_${sourceId}_to_${targetId}`,
      summary: `Saved checkpoint seq = ${newCheckpointSeq}`,
      detail: `Future syncs resume incrementally from seq ${newCheckpointSeq}.`,
    },
  ];

  const result: ReplicationRunResult = {
    sourceId,
    targetId,
    blocked: false,
    transferredRevs,
    conflictsDetected,
    steps,
  };

  return {
    result,
    network: {
      lastRun: result,
      peers: {
        ...network.peers,
        [sourceId]: {
          ...source,
          checkpoints: {
            ...source.checkpoints,
            [checkpointKey]: newCheckpointSeq,
          },
        },
        [targetId]: {
          ...target,
          store: nextTargetStore,
          changes: nextTargetChanges,
        },
      },
    },
  };
}

export function runBidirectionalSync(
  network: PeerNetworkState,
  peerAId: string,
  peerBId: string,
): { network: PeerNetworkState; forward: ReplicationRunResult; backward: ReplicationRunResult } {
  const first = runOneWayReplication(network, peerAId, peerBId);
  const second = runOneWayReplication(first.network, peerBId, peerAId);
  return {
    network: second.network,
    forward: first.result,
    backward: second.result,
  };
}

export function resolveConflictOnPeer(
  network: PeerNetworkState,
  peerId: string,
  docId: string,
  chosenParentRev: string,
  mergedData: JsonRecord,
): { network: PeerNetworkState; winningRev: string; tombstonedRevs: string[] } {
  const peer = network.peers[peerId];
  if (!peer) return { network, winningRev: '', tombstonedRevs: [] };

  const resolved = resolveDocumentConflict(
    peer.store,
    docId,
    chosenParentRev,
    mergedData,
    `${peerId}-resolver`,
  );

  const newEntries = [
    ...resolved.tombstonedRevs.map((rev, idx) => ({
      seq: peer.store.updateSeq + idx + 1,
      docId,
      rev,
      deleted: true,
    })),
    {
      seq: resolved.store.updateSeq,
      docId,
      rev: resolved.winningRev,
      deleted: false,
    },
  ];

  return {
    winningRev: resolved.winningRev,
    tombstonedRevs: resolved.tombstonedRevs,
    network: {
      ...network,
      peers: {
        ...network.peers,
        [peerId]: {
          ...peer,
          store: resolved.store,
          changes: [...peer.changes, ...newEntries],
        },
      },
    },
  };
}
