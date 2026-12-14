import { motion } from 'framer-motion';
import {
  Activity,
  Cpu,
  Power,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, MetricTile, PanelCard, StatusPill } from '../components/ui/Primitives';
import {
  type ClusterOpResult,
  type ClusterState,
  createClusterState,
  executeClusterRead,
  executeClusterWrite,
  isStrongQuorum,
  reconfigureCluster,
  routeKeyToShard,
  toggleClusterNodeHealth,
} from '../sim';

const SHARD_COLORS = [
  '#38bdf8',
  '#a855f7',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#06b6d4',
  '#ec4899',
  '#84cc16',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function Chapter5ShardingQuorum() {
  const [cluster, setCluster] = useState<ClusterState>(() => {
    let c = createClusterState(4, 3, 2, 2);
    c = executeClusterWrite(c, 'user:maya', '1').state;
    c = executeClusterWrite(c, 'invoice:901', '1').state;
    return c;
  });
  const [keyInput, setKeyInput] = useState('user:maya');
  const [lastOp, setLastOp] = useState<ClusterOpResult | null>(null);
  const [writeSeq, setWriteSeq] = useState(2);

  const previewRoute = routeKeyToShard(cluster, keyInput.trim() || 'user:maya');
  const strong = isStrongQuorum(cluster.r, cluster.w, cluster.n);

  const handlePut = () => {
    const cleanKey = keyInput.trim() || 'user:maya';
    const res = executeClusterWrite(cluster, cleanKey, String(writeSeq));
    setCluster(res.state);
    setLastOp(res.result);
    setWriteSeq((v) => v + 1);
  };

  const handleGet = () => {
    const cleanKey = keyInput.trim() || 'user:maya';
    const res = executeClusterRead(cluster, cleanKey);
    setCluster(res.state);
    setLastOp(res.result);
  };

  const handleToggleNode = (nodeId: string) => {
    const toggled = toggleClusterNodeHealth(cluster, nodeId);
    setCluster(toggled.state);
  };

  const handleParamChange = (patch: { q?: number; n?: number; w?: number; r?: number }) => {
    setCluster((prev) => reconfigureCluster(prev, patch));
    setLastOp(null);
  };

  const handleReset = () => {
    let c = createClusterState(4, 3, 2, 2);
    c = executeClusterWrite(c, 'user:maya', '1').state;
    c = executeClusterWrite(c, 'invoice:901', '1').state;
    setCluster(c);
    setKeyInput('user:maya');
    setLastOp(null);
    setWriteSeq(2);
  };

  // Coordinates for 4 cluster nodes on right side of SVG
  const nodePositions = [
    { x: 545, y: 42 },
    { x: 705, y: 42 },
    { x: 545, y: 185 },
    { x: 705, y: 185 },
  ];

  const ringCx = 195;
  const ringCy = 158;
  const ringR = 104;
  const keyAngle = previewRoute.hashFraction * 360;
  const keyDot = polarToCartesian(ringCx, ringCy, ringR, keyAngle);

  return (
    <div className="space-y-5">
      {/* Main Cluster Topology + Consistent Hash Ring */}
      <PanelCard
        title="Dynamo-Style Consistent Hash Ring & 4-Node Masterless Cluster"
        subtitle="Enter any custom `_id` to watch CRC32 route it to a Shard & its N Replicas. Click any server node on the right to KILL or REVIVE it!"
        badge={
          <StatusPill color={strong ? 'emerald' : 'amber'}>
            {strong
              ? `STRONG QUORUM: R(${cluster.r}) + W(${cluster.w}) > N(${cluster.n})`
              : `EVENTUAL QUORUM: R(${cluster.r}) + W(${cluster.w}) ≤ N(${cluster.n})`}
          </StatusPill>
        }
      >
        {/* Top Interactive Control Strip */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Type any _id (e.g. student:alex)"
            className="w-56 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-rose-400 focus:outline-none"
          />
          <ActionButton variant="primary" icon={<Send className="h-3.5 w-3.5" />} onClick={handlePut}>
            PUT Document (W={cluster.w})
          </ActionButton>
          <ActionButton variant="sky" icon={<Search className="h-3.5 w-3.5" />} onClick={handleGet}>
            GET Document (R={cluster.r})
          </ActionButton>
          <ActionButton variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={handleReset}>
            Reset Cluster
          </ActionButton>

          {/* Preset quick keys */}
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {['user:maya', 'invoice:901', 'sensor:42', 'cart:77'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setKeyInput(preset)}
                className="cursor-pointer rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-sky-500/50 hover:text-sky-200"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Animated SVG: Left = Consistent Hash Ring, Right = 4 Clickable Nodes */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            viewBox="0 0 860 315"
            className="h-auto w-full"
            role="img"
            aria-label="Consistent hash ring and 4-node CouchDB cluster"
          >
            {/* Section Labels */}
            <text x={ringCx} y="22" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              HASH RING (00000000 – ffffffff) · Q={cluster.q} SHARDS
            </text>
            <text x="645" y="22" textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              CLUSTER NODES (CLICK ANY NODE TO KILL / REVIVE)
            </text>

            {/* Shard Arcs around Ring */}
            {cluster.shards.map((shard) => {
              const spanDeg = 360 / cluster.q;
              const startDeg = shard.shardId * spanDeg + 1.5;
              const endDeg = (shard.shardId + 1) * spanDeg - 1.5;
              const isSelectedShard = shard.shardId === previewRoute.shard.shardId;
              const color = SHARD_COLORS[shard.shardId % SHARD_COLORS.length];
              const labelPos = polarToCartesian(
                ringCx,
                ringCy,
                ringR + 24,
                shard.shardId * spanDeg + spanDeg / 2,
              );

              return (
                <g key={shard.shardId}>
                  <path
                    d={describeArc(ringCx, ringCy, ringR, startDeg, endDeg)}
                    fill="none"
                    stroke={color}
                    strokeWidth={isSelectedShard ? 14 : 8}
                    strokeOpacity={isSelectedShard ? 1 : 0.35}
                    strokeLinecap="round"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 3}
                    textAnchor="middle"
                    fill={isSelectedShard ? '#ffffff' : '#64748b'}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    S{shard.shardId}
                  </text>
                </g>
              );
            })}

            {/* Center Hash Readout */}
            <circle cx={ringCx} cy={ringCy} r="62" fill="#0f172a" stroke="#1e293b" strokeWidth="1.5" />
            <text x={ringCx} y={ringCy - 18} textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              CRC32 HASH
            </text>
            <text x={ringCx} y={ringCy + 2} textAnchor="middle" fill="#38bdf8" fontSize="13" fontWeight="800" fontFamily="JetBrains Mono, monospace">
              0x{previewRoute.hashHex}
            </text>
            <text x={ringCx} y={ringCy + 22} textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              → Shard {previewRoute.shard.shardId}
            </text>

            {/* Animated Key Dot on Ring */}
            <motion.circle
              cx={keyDot.x}
              cy={keyDot.y}
              r="9"
              fill="#f43f5e"
              stroke="#ffffff"
              strokeWidth="2.5"
              animate={{ cx: keyDot.x, cy: keyDot.y }}
              transition={{ type: 'spring', stiffness: 220, damping: 22 }}
            />

            {/* Routing Lines from Selected Shard to Replica Nodes */}
            {cluster.nodes.map((node, idx) => {
              const pos = nodePositions[idx];
              const isReplica = previewRoute.shard.replicaNodeIds.includes(node.id);
              const isCoordinator = lastOp?.coordinatorId === node.id;
              if (!isReplica) return null;

              const lineColor = !node.alive
                ? '#f43f5e'
                : lastOp?.respondedNodeIds.includes(node.id)
                  ? '#10b981'
                  : '#38bdf8';

              return (
                <g key={`route-${node.id}`}>
                  <line
                    x1={ringCx + ringR + 18}
                    y1={ringCy}
                    x2={pos.x}
                    y2={pos.y + 46}
                    stroke={lineColor}
                    strokeWidth={isCoordinator ? 2.8 : 2}
                    strokeDasharray={node.alive ? 'none' : '6 5'}
                    strokeOpacity="0.75"
                  />
                  {node.alive && lastOp && (
                    <motion.circle
                      key={`${lastOp.docId}-${writeSeq}-${node.id}`}
                      r="5"
                      fill={lineColor}
                      initial={{ cx: ringCx + ringR + 18, cy: ringCy }}
                      animate={{ cx: pos.x, cy: pos.y + 46 }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                    />
                  )}
                </g>
              );
            })}

            {/* 4 Interactive Cluster Node Cards */}
            {cluster.nodes.map((node, idx) => {
              const pos = nodePositions[idx];
              const isReplica = previewRoute.shard.replicaNodeIds.includes(node.id);
              const isCoordinator = lastOp?.coordinatorId === node.id;
              const docCount = Object.keys(node.storedDocs).length;
              const ownedShards = cluster.shards
                .filter((s) => s.replicaNodeIds.includes(node.id))
                .map((s) => `S${s.shardId}`);

              return (
                <g
                  key={node.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => handleToggleNode(node.id)}
                  className="cursor-pointer"
                >
                  <rect
                    width="142"
                    height="104"
                    rx="14"
                    fill={!node.alive ? '#2d0a14' : isReplica ? '#0f1f2e' : '#0f172a'}
                    stroke={
                      !node.alive
                        ? '#f43f5e'
                        : isReplica
                          ? '#38bdf8'
                          : '#334155'
                    }
                    strokeWidth={isReplica || !node.alive ? 2 : 1.3}
                    strokeDasharray={!node.alive ? '6 4' : 'none'}
                  />

                  {/* Status dot */}
                  <circle
                    cx="16"
                    cy="20"
                    r="5"
                    fill={node.alive ? '#10b981' : '#f43f5e'}
                  />
                  <text x="28" y="24" fill="#f8fafc" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                    {node.id}
                  </text>

                  {/* Coordinator or Dead tag */}
                  <text
                    x="130"
                    y="23"
                    textAnchor="end"
                    fill={!node.alive ? '#fda4af' : isCoordinator ? '#fbbf24' : '#64748b'}
                    fontSize="8.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {!node.alive ? 'DOWN' : isCoordinator ? 'COORD' : 'PEER'}
                  </text>

                  <text x="14" y="45" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    Shards: {ownedShards.slice(0, 4).join(', ')}
                    {ownedShards.length > 4 ? '…' : ''}
                  </text>

                  <text x="14" y="64" fill="#cbd5e1" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    Docs stored: {docCount}
                  </text>

                  {node.pendingCatchup > 0 && !node.alive && (
                    <text x="14" y="81" fill="#fbbf24" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                      Missed writes: {node.pendingCatchup}
                    </text>
                  )}

                  <text
                    x="71"
                    y="95"
                    textAnchor="middle"
                    fill={node.alive ? '#64748b' : '#fda4af'}
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {node.alive ? 'Click to Kill Node' : 'Click to Revive & Sync'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Last Operation Result Banner */}
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            !lastOp
              ? 'border-slate-800 bg-slate-900/80 text-slate-300'
              : lastOp.httpStatus === 201 || lastOp.httpStatus === 200
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : lastOp.httpStatus === 202
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-rose-500/45 bg-rose-500/15 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0" />
            <span className="font-mono">
              {lastOp
                ? `[${lastOp.op} ${lastOp.docId}] ${lastOp.message}`
                : `Preview: "${keyInput || 'user:maya'}" hashes to 0x${previewRoute.hashHex} → Shard ${previewRoute.shard.shardId} (${previewRoute.shard.replicaNodeIds.join(', ')})`}
            </span>
          </div>
          {lastOp && (
            <StatusPill color={lastOp.quorumMet ? 'emerald' : 'amber'}>
              ACKs: {lastOp.respondedNodeIds.length}/{cluster.n} (Need {lastOp.requiredQuorum})
            </StatusPill>
          )}
        </div>
      </PanelCard>

      {/* Bottom Row: Q / N / W / R Sliders + Quick Node Controls */}
      <div className="grid gap-5 lg:grid-cols-12">
        <PanelCard
          title="Tunable Clustering & Quorum Controls (Q, N, W, R)"
          subtitle="Adjust sharding and quorum parameters live to see how CouchDB trades latency, fault tolerance, and consistency."
          className="lg:col-span-7"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Q Shards */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>Q (Shards per DB)</span>
                <span className="font-mono text-sky-300">Q = {cluster.q}</span>
              </div>
              <div className="mt-2 flex gap-2">
                {[2, 4, 8].map((qVal) => (
                  <button
                    key={qVal}
                    type="button"
                    onClick={() => handleParamChange({ q: qVal })}
                    className={`flex-1 cursor-pointer rounded-lg border py-1.5 font-mono text-xs font-bold transition ${
                      cluster.q === qVal
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {qVal}
                  </button>
                ))}
              </div>
            </div>

            {/* N Replicas */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>N (Replicas per Shard)</span>
                <span className="font-mono text-emerald-300">N = {cluster.n}</span>
              </div>
              <div className="mt-2 flex gap-2">
                {[1, 2, 3].map((nVal) => (
                  <button
                    key={nVal}
                    type="button"
                    onClick={() => handleParamChange({ n: nVal })}
                    className={`flex-1 cursor-pointer rounded-lg border py-1.5 font-mono text-xs font-bold transition ${
                      cluster.n === nVal
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {nVal}
                  </button>
                ))}
              </div>
            </div>

            {/* W Write Quorum */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>W (Write Quorum)</span>
                <span className="font-mono text-rose-300">W = {cluster.w}</span>
              </div>
              <input
                type="range"
                min={1}
                max={cluster.n}
                value={cluster.w}
                onChange={(e) => handleParamChange({ w: Number(e.target.value) })}
                className="mt-2.5 w-full accent-rose-500"
              />
            </div>

            {/* R Read Quorum */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>R (Read Quorum)</span>
                <span className="font-mono text-amber-300">R = {cluster.r}</span>
              </div>
              <input
                type="range"
                min={1}
                max={cluster.n}
                value={cluster.r}
                onChange={(e) => handleParamChange({ r: Number(e.target.value) })}
                className="mt-2.5 w-full accent-amber-500"
              />
            </div>
          </div>
        </PanelCard>

        {/* Fault Tolerance Readout */}
        <PanelCard
          title="Live Node Health & Quorum Math"
          subtitle="Toggle nodes quickly or inspect surviving fault tolerance."
          className="lg:col-span-5"
        >
          <div className="grid grid-cols-2 gap-2">
            {cluster.nodes.map((node) => (
              <ActionButton
                key={node.id}
                variant={node.alive ? 'emerald' : 'rose'}
                icon={node.alive ? <Power className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
                onClick={() => handleToggleNode(node.id)}
              >
                {node.id}: {node.alive ? 'UP' : 'DEAD'}
              </ActionButton>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <MetricTile
              label="Quorum Overlap"
              value={`${cluster.r} + ${cluster.w} ${strong ? '>' : '≤'} ${cluster.n}`}
              hint={strong ? 'Read overlaps latest write' : 'Stale read possible'}
              accent={strong ? 'text-emerald-300' : 'text-amber-300'}
            />
            <MetricTile
              label="Healthy Nodes"
              value={`${cluster.nodes.filter((n) => n.alive).length} / ${cluster.nodes.length}`}
              hint="Masterless peer routing"
              accent="text-sky-300"
            />
          </div>

          <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
            {strong ? (
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <Cpu className="h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span>
              {strong
                ? 'Because R + W > N, at least one replica in every read quorum holds the most recent committed write.'
                : 'With R + W ≤ N, reads & writes are faster, but a reader might hit replicas that have not synced yet.'}
            </span>
          </div>
        </PanelCard>
      </div>
    </div>
  );
}
