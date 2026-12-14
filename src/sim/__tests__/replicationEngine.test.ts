import { describe, expect, it } from 'vitest';
import {
  createSeededPeerNetwork,
  editDocOnPeer,
  resolveConflictOnPeer,
  runBidirectionalSync,
  runOneWayReplication,
  togglePeerOnline,
} from '../replicationEngine';

describe('replicationEngine', () => {
  it('blocks replication while a peer is offline (Airplane Mode) while permitting local writes', () => {
    let net = createSeededPeerNetwork();
    net = togglePeerOnline(net, 'tablet');

    const edited = editDocOnPeer(net, 'tablet', 'patient:104', { dosageMg: 80 });
    expect(edited.newRev).toMatch(/^2-/);

    const blocked = runOneWayReplication(edited.network, 'tablet', 'cloud');
    expect(blocked.result.blocked).toBe(true);
    expect(blocked.result.reason).toContain('OFFLINE');
  });

  it('executes 4-stage sync after partition heals, surfaces deterministic conflict, and resolves cleanly', () => {
    let net = createSeededPeerNetwork();
    net = togglePeerOnline(net, 'tablet');

    // Diverging writes on tablet (offline) and cloud (online)
    net = editDocOnPeer(net, 'tablet', 'patient:104', { dosageMg: 80, notes: 'Tablet edit' }).network;
    net = editDocOnPeer(net, 'cloud', 'patient:104', { dosageMg: 60, notes: 'Cloud edit' }).network;

    // Reconnect tablet and run bidirectional replication
    net = togglePeerOnline(net, 'tablet');
    const synced = runBidirectionalSync(net, 'tablet', 'cloud');
    net = synced.network;

    expect(synced.forward.blocked).toBe(false);
    expect(synced.forward.steps.map((s) => s.stage)).toEqual([
      'CHANGES',
      'REVS_DIFF',
      'BULK_DOCS',
      'CHECKPOINT',
    ]);

    // Both peers converge to the exact same deterministic winner and conflict list
    const cloudTree = net.peers.cloud.store.docs['patient:104'];
    const tabletTree = net.peers.tablet.store.docs['patient:104'];
    expect(cloudTree.winningRev).toBe(tabletTree.winningRev);
    expect(cloudTree.conflictRevs).toHaveLength(1);
    expect(tabletTree.conflictRevs).toHaveLength(1);

    // Resolve conflict on cloud and replicate resolution back to tablet
    const resolved = resolveConflictOnPeer(net, 'cloud', 'patient:104', cloudTree.winningRev, {
      patient: 'Maya Lin',
      dosageMg: 70,
      status: 'Merged',
      notes: 'Doctor + Medic agreed on 70mg',
    });
    const resynced = runOneWayReplication(resolved.network, 'cloud', 'tablet');
    expect(resynced.network.peers.cloud.store.docs['patient:104'].conflictRevs).toHaveLength(0);
    expect(resynced.network.peers.tablet.store.docs['patient:104'].conflictRevs).toHaveLength(0);
  });
});
