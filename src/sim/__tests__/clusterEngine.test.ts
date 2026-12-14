import { describe, expect, it } from 'vitest';
import {
  createClusterState,
  executeClusterRead,
  executeClusterWrite,
  isStrongQuorum,
  reconfigureCluster,
  routeKeyToShard,
  toggleClusterNodeHealth,
} from '../clusterEngine';

describe('clusterEngine', () => {
  it('deterministically hashes keys onto Q shard ranges with N distinct replicas', () => {
    const cluster = createClusterState(4, 3, 2, 2);
    expect(cluster.shards).toHaveLength(4);
    for (const shard of cluster.shards) {
      expect(new Set(shard.replicaNodeIds).size).toBe(3);
    }

    const r1 = routeKeyToShard(cluster, 'user:maya');
    const r2 = routeKeyToShard(cluster, 'user:maya');
    expect(r1.hashHex).toBe(r2.hashHex);
    expect(r1.shard.shardId).toBe(r2.shard.shardId);
  });

  it('evaluates R + W > N strong quorum correctly', () => {
    expect(isStrongQuorum(2, 2, 3)).toBe(true);
    expect(isStrongQuorum(1, 2, 3)).toBe(false);
    expect(isStrongQuorum(1, 3, 3)).toBe(true);
  });

  it('handles node failure gracefully (201 while W met, 202 degraded below W) and catches up on revive', () => {
    let cluster = createClusterState(4, 3, 2, 2);
    const { shard } = routeKeyToShard(cluster, 'invoice:901');
    const [n1, n2] = shard.replicaNodeIds;

    // Kill 1 replica -> 2/3 alive -> W=2 still met -> 201 Created
    cluster = toggleClusterNodeHealth(cluster, n1).state;
    const w1 = executeClusterWrite(cluster, 'invoice:901', '1');
    cluster = w1.state;
    expect(w1.result.httpStatus).toBe(201);
    expect(w1.result.quorumMet).toBe(true);

    // Kill 2nd replica -> 1/3 alive -> below W=2 -> 202 Accepted (AP availability!)
    cluster = toggleClusterNodeHealth(cluster, n2).state;
    const w2 = executeClusterWrite(cluster, 'invoice:901', '2');
    cluster = w2.state;
    expect(w2.result.httpStatus).toBe(202);
    expect(w2.result.quorumMet).toBe(false);

    // Revive n1 -> catches up latest rev
    const revived = toggleClusterNodeHealth(cluster, n1);
    expect(revived.revived).toBe(true);
    expect(revived.caughtUpDocs).toBeGreaterThanOrEqual(1);

    const read = executeClusterRead(revived.state, 'invoice:901');
    expect(read.result.httpStatus).toBe(200);
    expect(read.result.quorumMet).toBe(true);
  });

  it('reconfigures Q, N, W, R safely within bounds', () => {
    const cluster = reconfigureCluster(createClusterState(4, 3, 2, 2), {
      q: 8,
      n: 2,
      w: 3, // should clamp to N=2
      r: 3, // should clamp to N=2
    });
    expect(cluster.shards).toHaveLength(8);
    expect(cluster.n).toBe(2);
    expect(cluster.w).toBe(2);
    expect(cluster.r).toBe(2);
  });
});
