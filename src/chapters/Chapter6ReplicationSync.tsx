import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  GitMerge,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, PanelCard, StatusPill } from '../components/ui/Primitives';
import {
  createSeededPeerNetwork,
  editDocOnPeer,
  type JsonRecord,
  type PeerNetworkState,
  type ReplicationRunResult,
  resolveConflictOnPeer,
  runBidirectionalSync,
  togglePeerOnline,
} from '../sim';

export function Chapter6ReplicationSync() {
  const [network, setNetwork] = useState<PeerNetworkState>(() => createSeededPeerNetwork());
  const [lastSync, setLastSync] = useState<ReplicationRunResult | null>(null);
  const [syncPulseKey, setSyncPulseKey] = useState(0);

  const cloud = network.peers.cloud;
  const clinic = network.peers.clinic;
  const tablet = network.peers.tablet;

  const cloudTree = cloud.store.docs['patient:104'];
  const tabletTree = tablet.store.docs['patient:104'];
  const clinicTree = clinic.store.docs['patient:104'];

  const hasConflict = (cloudTree?.conflictRevs.length ?? 0) > 0;

  const handleToggleOffline = (peerId: string) => {
    setNetwork((prev) => togglePeerOnline(prev, peerId));
  };

  const handleEditTablet = () => {
    const res = editDocOnPeer(network, 'tablet', 'patient:104', {
      dosageMg: 75,
      status: 'Adjusted in Field',
      notes: 'Field medic raised dosage to 75mg',
    });
    setNetwork(res.network);
  };

  const handleEditCloud = () => {
    const res = editDocOnPeer(network, 'cloud', 'patient:104', {
      dosageMg: 60,
      status: 'HQ Doctor Review',
      notes: 'HQ doctor set dosage to 60mg',
    });
    setNetwork(res.network);
  };

  const handleEditClinic = () => {
    const res = editDocOnPeer(network, 'clinic', 'patient:104', {
      dosageMg: 55,
      status: 'Clinic Checkup',
      notes: 'Nurse recorded 55mg at clinic',
    });
    setNetwork(res.network);
  };

  const handleSyncAll = () => {
    let next = network;
    const tc = runBidirectionalSync(next, 'tablet', 'cloud');
    next = tc.network;
    const cc = runBidirectionalSync(next, 'clinic', 'cloud');
    next = cc.network;
    setNetwork(next);
    setLastSync(tc.forward.blocked ? tc.forward : tc.forward.transferredRevs.length > 0 ? tc.forward : tc.backward);
    setSyncPulseKey((k) => k + 1);
  };

  const handleResolveConflict = (mode: 'merge' | 'keep-winner') => {
    if (!cloudTree) return;
    const winner = cloudTree.nodes[cloudTree.winningRev];
    const mergedData: JsonRecord =
      mode === 'merge'
        ? {
            patient: 'Maya Lin',
            dosageMg: 68,
            status: 'Resolved & Merged',
            notes: 'Doctor + Field Medic reconciled to 68mg',
          }
        : {
            ...winner.data,
            status: 'Conflict Resolved (Kept Winner)',
          };

    const resolved = resolveConflictOnPeer(
      network,
      'cloud',
      'patient:104',
      cloudTree.winningRev,
      mergedData,
    );

    // Push resolution out to online peers automatically
    let next = resolved.network;
    if (next.peers.tablet.online) {
      next = runBidirectionalSync(next, 'cloud', 'tablet').network;
    }
    if (next.peers.clinic.online) {
      next = runBidirectionalSync(next, 'cloud', 'clinic').network;
    }
    setNetwork(next);
    setSyncPulseKey((k) => k + 1);
  };

  const handleReset = () => {
    setNetwork(createSeededPeerNetwork());
    setLastSync(null);
    setSyncPulseKey(0);
  };

  // Build Revision Tree DAG positions for SVG from Cloud's perspective
  const dagNodes = cloudTree
    ? Object.values(cloudTree.nodes).sort((a, b) =>
        a.generation !== b.generation ? a.generation - b.generation : a.rev.localeCompare(b.rev),
      )
    : [];

  const nodesByGen = new Map<number, typeof dagNodes>();
  for (const nd of dagNodes) {
    const arr = nodesByGen.get(nd.generation) ?? [];
    arr.push(nd);
    nodesByGen.set(nd.generation, arr);
  }

  const dagCoords = new Map<string, { x: number; y: number }>();
  for (const [gen, list] of nodesByGen.entries()) {
    const x = 95 + (gen - 1) * 210;
    const totalH = (list.length - 1) * 70;
    const startY = 92 - totalH / 2;
    list.forEach((nd, i) => {
      dagCoords.set(nd.rev, { x, y: startY + i * 70 });
    });
  }

  return (
    <div className="space-y-5">
      {/* Top 3-Peer Offline-First Multi-Master Topology */}
      <PanelCard
        title="Multi-Master Offline-First Sync (3 Equal Peers)"
        subtitle="Cut the Wi-Fi on any device, edit `patient:104` concurrently on both sides, reconnect, and run CouchDB's 4-step HTTP replication handshake!"
        badge={
          <StatusPill color={hasConflict ? 'amber' : !tablet.online || !clinic.online ? 'rose' : 'emerald'}>
            {hasConflict
              ? 'CONFLICT BRANCHES PRESERVED (DETERMINISTIC WINNER)'
              : !tablet.online || !clinic.online
                ? 'PARTITION ACTIVE (LOCAL WRITES OPEN)'
                : 'ALL PEERS CONVERGED'}
          </StatusPill>
        }
      >
        {/* Action Bar */}
        <div className="mb-4 flex flex-wrap gap-2">
          <ActionButton
            variant={tablet.online ? 'amber' : 'emerald'}
            icon={tablet.online ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            onClick={() => handleToggleOffline('tablet')}
          >
            {tablet.online ? '1. Tablet: Airplane Mode' : '3. Tablet: Go Online'}
          </ActionButton>

          <ActionButton variant="sky" icon={<GitBranch className="h-3.5 w-3.5" />} onClick={handleEditTablet}>
            2a. Edit on Tablet (75mg)
          </ActionButton>

          <ActionButton variant="violet" icon={<GitBranch className="h-3.5 w-3.5" />} onClick={handleEditCloud}>
            2b. Edit on Cloud HQ (60mg)
          </ActionButton>

          <ActionButton variant="secondary" onClick={handleEditClinic}>
            Edit on Clinic (55mg)
          </ActionButton>

          <ActionButton
            variant="primary"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={handleSyncAll}
          >
            4. Run 4-Step Sync Protocol
          </ActionButton>

          <ActionButton variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={handleReset}>
            Reset
          </ActionButton>
        </div>

        {/* 3-Peer Network SVG */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            viewBox="0 0 860 220"
            className="h-auto w-full"
            role="img"
            aria-label="3-peer multi-master replication topology"
          >
            {/* Link: Tablet <-> Cloud */}
            <line
              x1="255"
              y1="110"
              x2="325"
              y2="110"
              stroke={tablet.online && cloud.online ? '#10b981' : '#f43f5e'}
              strokeWidth="2.5"
              strokeDasharray={tablet.online && cloud.online ? 'none' : '7 5'}
            />
            <text
              x="290"
              y="97"
              textAnchor="middle"
              fill={tablet.online ? '#6ee7b7' : '#fda4af'}
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {tablet.online ? 'HTTP SYNC' : 'OFFLINE'}
            </text>

            {/* Link: Cloud <-> Clinic */}
            <line
              x1="535"
              y1="110"
              x2="605"
              y2="110"
              stroke={clinic.online && cloud.online ? '#10b981' : '#f43f5e'}
              strokeWidth="2.5"
              strokeDasharray={clinic.online && cloud.online ? 'none' : '7 5'}
            />
            <text
              x="570"
              y="97"
              textAnchor="middle"
              fill={clinic.online ? '#6ee7b7' : '#fda4af'}
              fontSize="9.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {clinic.online ? 'HTTP SYNC' : 'OFFLINE'}
            </text>

            {/* Animated Sync Packets */}
            {syncPulseKey > 0 && tablet.online && (
              <motion.circle
                key={`t2c-${syncPulseKey}`}
                r="6"
                fill="#38bdf8"
                initial={{ cx: 255, cy: 110 }}
                animate={{ cx: [255, 325, 255], cy: 110 }}
                transition={{ duration: 0.9 }}
              />
            )}
            {syncPulseKey > 0 && clinic.online && (
              <motion.circle
                key={`c2l-${syncPulseKey}`}
                r="6"
                fill="#10b981"
                initial={{ cx: 535, cy: 110 }}
                animate={{ cx: [535, 605, 535], cy: 110 }}
                transition={{ duration: 0.9 }}
              />
            )}

            {/* Peer Cards */}
            {[
              { peer: tablet, tree: tabletTree, x: 20, accent: '#38bdf8' },
              { peer: cloud, tree: cloudTree, x: 325, accent: '#f43f5e' },
              { peer: clinic, tree: clinicTree, x: 605, accent: '#a855f7' },
            ].map(({ peer, tree, x, accent }) => {
              const winner = tree ? tree.nodes[tree.winningRev] : null;
              const conflicts = tree?.conflictRevs.length ?? 0;

              return (
                <g key={peer.id} transform={`translate(${x}, 22)`}>
                  <rect
                    width="235"
                    height="174"
                    rx="16"
                    fill="#0f172a"
                    stroke={!peer.online ? '#f43f5e' : conflicts > 0 ? '#f59e0b' : accent}
                    strokeWidth="2"
                    strokeDasharray={!peer.online ? '6 4' : 'none'}
                  />
                  <circle cx="18" cy="22" r="5" fill={peer.online ? '#10b981' : '#f43f5e'} />
                  <text x="30" y="26" fill="#f8fafc" fontSize="11.5" fontWeight="800">
                    {peer.name}
                  </text>
                  <text
                    x="220"
                    y="26"
                    textAnchor="end"
                    fill={peer.online ? '#6ee7b7' : '#fda4af'}
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    seq:{peer.store.updateSeq}
                  </text>
                  <line x1="14" y1="36" x2="221" y2="36" stroke="#1e293b" />

                  <text x="16" y="56" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    patient:104
                  </text>
                  <text x="16" y="76" fill="#fbbf24" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    winner: {winner?.rev ?? '—'}
                  </text>
                  <text x="16" y="96" fill="#e2e8f0" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    dosageMg: {String(winner?.data.dosageMg ?? '—')} mg
                  </text>
                  <text x="16" y="114" fill="#94a3b8" fontSize="9.5">
                    {String(winner?.data.status ?? '')}
                  </text>

                  {/* Conflict indicator */}
                  <rect
                    x="14"
                    y="128"
                    width="207"
                    height="32"
                    rx="8"
                    fill={conflicts > 0 ? '#f59e0b22' : '#10b98118'}
                    stroke={conflicts > 0 ? '#f59e0b' : '#10b981'}
                    strokeOpacity="0.5"
                  />
                  <text
                    x="117"
                    y="148"
                    textAnchor="middle"
                    fill={conflicts > 0 ? '#fcd34d' : '#6ee7b7'}
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {conflicts > 0
                      ? `⚠ ${conflicts} Conflict Branch(es) Saved`
                      : '✓ Clean Single Winning Leaf'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </PanelCard>

      {/* Bottom Row: Revision Tree DAG + 4-Step Replication Handshake */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Live Revision Tree DAG SVG */}
        <PanelCard
          title="Live Revision Tree DAG (`patient:104`)"
          subtitle="CouchDB keeps every concurrent edit as a branch and picks the exact same deterministic winner everywhere."
          badge={
            hasConflict ? (
              <StatusPill color="amber">CONFLICT DETECTED</StatusPill>
            ) : (
              <StatusPill color="emerald">CLEAN TREE</StatusPill>
            )
          }
          className="lg:col-span-7"
        >
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/90 p-2">
            <svg viewBox="0 0 650 185" className="h-auto w-full" role="img" aria-label="Document revision tree DAG">
              {/* Edges from parentRev -> rev */}
              {dagNodes.map((nd) => {
                if (!nd.parentRev) return null;
                const from = dagCoords.get(nd.parentRev);
                const to = dagCoords.get(nd.rev);
                if (!from || !to) return null;
                const isWinner = nd.rev === cloudTree?.winningRev;
                return (
                  <line
                    key={`${nd.parentRev}->${nd.rev}`}
                    x1={from.x + 64}
                    y1={from.y}
                    x2={to.x - 64}
                    y2={to.y}
                    stroke={nd.deleted ? '#64748b' : isWinner ? '#10b981' : '#f59e0b'}
                    strokeWidth={isWinner ? 2.6 : 1.8}
                    strokeDasharray={nd.deleted ? '4 3' : 'none'}
                  />
                );
              })}

              {/* Revision Nodes */}
              {dagNodes.map((nd) => {
                const pos = dagCoords.get(nd.rev);
                if (!pos) return null;
                const isWinner = nd.rev === cloudTree?.winningRev;
                const isConflict = cloudTree?.conflictRevs.includes(nd.rev);
                return (
                  <motion.g
                    key={nd.rev}
                    initial={{ scale: 0.85, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transform={`translate(${pos.x - 64}, ${pos.y - 25})`}
                  >
                    <rect
                      width="128"
                      height="50"
                      rx="10"
                      fill={
                        nd.deleted
                          ? '#1e293b'
                          : isWinner
                            ? '#10b98126'
                            : isConflict
                              ? '#f59e0b24'
                              : '#0f172a'
                      }
                      stroke={
                        nd.deleted
                          ? '#64748b'
                          : isWinner
                            ? '#10b981'
                            : isConflict
                              ? '#f59e0b'
                              : '#475569'
                      }
                      strokeWidth={isWinner || isConflict ? 2 : 1.3}
                    />
                    <text
                      x="64"
                      y="18"
                      textAnchor="middle"
                      fill={nd.deleted ? '#94a3b8' : isWinner ? '#6ee7b7' : isConflict ? '#fcd34d' : '#e2e8f0'}
                      fontSize="10"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {nd.rev}
                    </text>
                    <text x="64" y="32" textAnchor="middle" fill="#cbd5e1" fontSize="9">
                      {nd.deleted
                        ? 'TOMBSTONE (_deleted)'
                        : `${String(nd.data.dosageMg ?? '?')}mg · ${nd.author}`}
                    </text>
                    <text
                      x="64"
                      y="44"
                      textAnchor="middle"
                      fill={isWinner ? '#10b981' : isConflict ? '#f59e0b' : '#64748b'}
                      fontSize="8"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {isWinner ? '★ WINNER' : isConflict ? 'CONFLICT LEAF' : nd.deleted ? 'PRUNED' : 'ANCESTOR'}
                    </text>
                  </motion.g>
                );
              })}
            </svg>
          </div>

          {/* Conflict Resolution Actions */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {hasConflict ? (
              <>
                <ActionButton
                  variant="emerald"
                  icon={<GitMerge className="h-3.5 w-3.5" />}
                  onClick={() => handleResolveConflict('merge')}
                >
                  Resolve Conflict: Merge (68mg) & Tombstone Loser
                </ActionButton>
                <ActionButton
                  variant="amber"
                  onClick={() => handleResolveConflict('keep-winner')}
                >
                  Keep Deterministic Winner & Prune Loser
                </ActionButton>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  No unresolved conflicts. Put Tablet in Airplane Mode, edit both Tablet & Cloud, reconnect, and Sync to create a branch!
                </span>
              </div>
            )}
          </div>
        </PanelCard>

        {/* 4-Step HTTP Replication Handshake Inspector */}
        <PanelCard
          title="CouchDB 4-Step Replication Handshake"
          subtitle="How CouchDB syncs incrementally over plain HTTP without re-sending old data."
          className="lg:col-span-5"
        >
          {!lastSync ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs text-slate-400">
              Click <strong className="text-rose-300">Run 4-Step Sync Protocol</strong> above to trace the live HTTP replication handshake (`_changes` → `_revs_diff` → `_bulk_docs` → `_local`).
            </div>
          ) : lastSync.blocked ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{lastSync.reason}</span>
            </div>
          ) : (
            <div className="space-y-2">
              {lastSync.steps.map((step, i) => (
                <div
                  key={step.stage}
                  className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      {i + 1}. {step.method}
                    </span>
                    <span className="truncate font-mono text-[11px] font-semibold text-slate-200">
                      {step.endpoint}
                    </span>
                  </div>
                  <div className="mt-1 font-semibold text-emerald-300">{step.summary}</div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-slate-400">{step.detail}</div>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
}
