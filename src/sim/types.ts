export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonRecord = Record<string, JsonValue>;

// ============================================================================
// MVCC & Revision Tree Types
// ============================================================================

export interface RevisionNode {
  rev: string;
  generation: number;
  parentRev: string | null;
  data: JsonRecord;
  deleted: boolean;
  author: string;
  timestamp: number;
}

export interface DocumentTree {
  id: string;
  nodes: Record<string, RevisionNode>;
  winningRev: string;
  conflictRevs: string[];
  updateSeq: number;
}

export interface MvccStore {
  docs: Record<string, DocumentTree>;
  updateSeq: number;
}

export interface HttpResult<T = unknown> {
  status: 200 | 201 | 202 | 404 | 409 | 500;
  statusText: string;
  ok: boolean;
  body: T;
  headers: Record<string, string>;
}

// ============================================================================
// Append-Only B-Tree Storage Engine Types
// ============================================================================

export type BlockKind = 'leaf' | 'branch' | 'root' | 'header' | 'corrupt';

export interface StorageBlock {
  blockId: number;
  offsetBytes: number;
  sizeBytes: number;
  kind: BlockKind;
  label: string;
  docId?: string;
  rev?: string;
  childBlockIds: number[];
  live: boolean;
  valid: boolean;
  generation: number;
}

export interface StorageState {
  blocks: StorageBlock[];
  nextBlockId: number;
  totalBytesWritten: number;
  liveHeaderBlockId: number | null;
  commitCount: number;
  compactionCount: number;
  docs: Record<string, { rev: string; leafBlockId: number; summary: string }>;
  lastCrashRecovery: {
    discardedBlocks: number[];
    recoveredHeaderId: number | null;
  } | null;
}

export interface ReadTrace {
  found: boolean;
  docId: string;
  rev?: string;
  visitedBlockIds: number[];
  hops: number;
}

export interface CompactionStats {
  bytesBefore: number;
  bytesAfter: number;
  blocksRemoved: number;
  reclaimedPercent: number;
}

// ============================================================================
// Sharding (Q), Replication (N) & Quorum (R/W) Cluster Types
// ============================================================================

export interface ClusterNode {
  id: string;
  name: string;
  region: string;
  alive: boolean;
  storedDocs: Record<string, { rev: string; shardId: number; stale?: boolean }>;
  pendingCatchup: number;
}

export interface ShardRange {
  shardId: number;
  startHex: string;
  endHex: string;
  startInt: number;
  endInt: number;
  replicaNodeIds: string[];
}

export interface ClusterState {
  q: number;
  n: number;
  w: number;
  r: number;
  nodes: ClusterNode[];
  shards: ShardRange[];
  coordinatorCursor: number;
}

export interface ClusterOpResult {
  op: 'PUT' | 'GET';
  docId: string;
  hashHex: string;
  hashFraction: number;
  shardId: number;
  shardRange: string;
  coordinatorId: string;
  targetNodeIds: string[];
  respondedNodeIds: string[];
  failedNodeIds: string[];
  requiredQuorum: number;
  quorumMet: boolean;
  strongConsistency: boolean;
  httpStatus: 200 | 201 | 202 | 404 | 500;
  message: string;
  rev?: string;
}

// ============================================================================
// Multi-Master Replication & Offline Sync Types
// ============================================================================

export interface ChangeFeedEntry {
  seq: number;
  docId: string;
  rev: string;
  deleted: boolean;
}

export interface PeerDatabase {
  id: string;
  name: string;
  role: 'cloud' | 'laptop' | 'tablet';
  online: boolean;
  store: MvccStore;
  changes: ChangeFeedEntry[];
  checkpoints: Record<string, number>;
}

export interface ReplicationStepTrace {
  stage: 'CHANGES' | 'REVS_DIFF' | 'BULK_DOCS' | 'CHECKPOINT';
  method: 'GET' | 'POST' | 'PUT';
  endpoint: string;
  summary: string;
  detail: string;
}

export interface ReplicationRunResult {
  sourceId: string;
  targetId: string;
  blocked: boolean;
  reason?: string;
  transferredRevs: Array<{ docId: string; rev: string }>;
  conflictsDetected: string[];
  steps: ReplicationStepTrace[];
}

export interface PeerNetworkState {
  peers: Record<string, PeerDatabase>;
  lastRun: ReplicationRunResult | null;
}

// ============================================================================
// Incremental MapReduce Views & Mango Query Types
// ============================================================================

export interface ProductDoc {
  _id: string;
  _rev: string;
  seq: number;
  name: string;
  category: string;
  price: number;
  stock: number;
  active: boolean;
}

export interface EmittedViewRow {
  docId: string;
  key: string;
  value: number;
  sourceSeq: number;
}

export interface ViewIndexState {
  name: string;
  lastIndexedSeq: number;
  rows: EmittedViewRow[];
  totalMapCalls: number;
}

export interface ViewQueryOptions {
  startKey?: string;
  endKey?: string;
  reduce: boolean;
  reduceFn: '_sum' | '_count' | '_stats';
  group: boolean;
}

export interface ViewQueryResult {
  reindexedDocIds: string[];
  skippedCachedDocIds: string[];
  rows: Array<{ key: string | null; value: number | { sum: number; count: number; min: number; max: number }; docId?: string }>;
  indexState: ViewIndexState;
}

export interface MangoSelector {
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  activeOnly?: boolean;
}

export interface MangoResult {
  matchedDocs: ProductDoc[];
  docsExamined: number;
  selectorJson: JsonRecord;
}

// ============================================================================
// Unified Sandbox & Event Log Types
// ============================================================================

export type EventCategory =
  | 'HTTP'
  | 'MVCC'
  | 'STORAGE'
  | 'SHARD'
  | 'SYNC'
  | 'CONFLICT'
  | 'VIEW'
  | 'FAULT';

export interface SimEvent {
  id: number;
  time: string;
  category: EventCategory;
  title: string;
  detail: string;
}

export interface SandboxState {
  cluster: ClusterState;
  storage: StorageState;
  network: PeerNetworkState;
  products: ProductDoc[];
  viewIndex: ViewIndexState;
  events: SimEvent[];
  nextEventId: number;
  tick: number;
  lastClusterOp: ClusterOpResult | null;
  activeScenario: string | null;
}
