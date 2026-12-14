import { motion } from 'framer-motion';
import {
  GraduationCap,
  Layers,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import {
  ActionButton,
  EventLogPanel,
  MetricTile,
  PanelCard,
  StatusPill,
} from '../components/ui/Primitives';
import {
  createSandboxState,
  type EventCategory,
  getStorageMetrics,
  PROFESSOR_QA_SCENARIOS,
  runProfessorScenario,
  sandboxAddProductAndQueryView,
  sandboxCompact,
  sandboxReadDoc,
  type SandboxState,
  sandboxSyncEdge,
  sandboxToggleEdgeOffline,
  sandboxToggleNode,
  sandboxWriteDoc,
} from '../sim';

export function Chapter9Sandbox() {
  const [sandbox, setSandbox] = useState<SandboxState>(() => createSandboxState());
  const [docIdInput, setDocIdInput] = useState('order:42');
  const [logFilter, setLogFilter] = useState<EventCategory | 'ALL'>('ALL');

  const storageMetrics = getStorageMetrics(sandbox.storage);
  const tablet = sandbox.network.peers.tablet;
  const cloud = sandbox.network.peers.cloud;
  const conflictCount = Object.values(cloud.store.docs).reduce(
    (sum, t) => sum + t.conflictRevs.length,
    0,
  );
  const liveNodes = sandbox.cluster.nodes.filter((n) => n.alive).length;

  const handleWrite = () => {
    setSandbox((prev) =>
      sandboxWriteDoc(prev, docIdInput, `Live sandbox write to ${docIdInput}`),
    );
  };

  const handleRead = () => {
    setSandbox((prev) => sandboxReadDoc(prev, docIdInput));
  };

  const handleRunPreset = (scenarioId: string) => {
    setSandbox((prev) => runProfessorScenario(prev, scenarioId));
    setLogFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {/* 1-Click Professor Q&A Presets */}
      <PanelCard
        title="1-Click Professor Q&A Preset Scenarios"
        subtitle="Got a tough question during Q&A? Trigger an instant end-to-end live demonstration below."
        badge={
          <StatusPill color="violet">
            <GraduationCap className="h-3 w-3" /> Q&amp;A FINALE MODE
          </StatusPill>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {PROFESSOR_QA_SCENARIOS.map((sc) => {
            const active = sandbox.activeScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleRunPreset(sc.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-rose-400 bg-rose-500/15 shadow-lg shadow-rose-950/40'
                    : 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
                }`}
              >
                <span className="inline-block rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                  {sc.badge}
                </span>
                <p className="mt-1.5 text-xs font-semibold leading-snug text-slate-100">
                  “{sc.question}”
                </p>
              </button>
            );
          })}
        </div>
      </PanelCard>

      {/* Main Sandbox Grid: Left = Unified Topology + Controls, Right = Live Event Log */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <PanelCard
            title="Unified CouchDB Cluster + Offline Edge Topology"
            subtitle="Click any server node to kill/revive it, or toggle the Field Tablet offline to test live partitioning."
            badge={
              <StatusPill color={conflictCount > 0 ? 'amber' : liveNodes < 3 ? 'rose' : 'emerald'}>
                {conflictCount > 0
                  ? `${conflictCount} CONFLICT BRANCH(ES)`
                  : liveNodes < 3
                    ? `${liveNodes}/3 NODES UP`
                    : 'CLUSTER HEALTHY'}
              </StatusPill>
            }
          >
            {/* Unified Live SVG */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
              <svg
                viewBox="0 0 640 245"
                className="h-auto w-full"
                role="img"
                aria-label="Unified CouchDB sandbox cluster and offline edge client"
              >
                {/* Edge Tablet Peer */}
                <g
                  transform="translate(16, 56)"
                  onClick={() => setSandbox((prev) => sandboxToggleEdgeOffline(prev))}
                  className="cursor-pointer"
                >
                  <rect
                    width="168"
                    height="122"
                    rx="14"
                    fill="#0f172a"
                    stroke={tablet.online ? '#10b981' : '#f59e0b'}
                    strokeWidth="2"
                    strokeDasharray={tablet.online ? 'none' : '6 4'}
                  />
                  <circle cx="16" cy="20" r="5" fill={tablet.online ? '#10b981' : '#f59e0b'} />
                  <text x="28" y="24" fill="#f8fafc" fontSize="11" fontWeight="800">
                    Edge Tablet
                  </text>
                  <text x="14" y="45" fill={tablet.online ? '#6ee7b7' : '#fcd34d'} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    {tablet.online ? 'ONLINE (PouchDB)' : 'OFFLINE (AP MODE)'}
                  </text>
                  <text x="14" y="66" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    seq: {tablet.store.updateSeq}
                  </text>
                  <text x="14" y="84" fill="#cbd5e1" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    winner: {tablet.store.docs['patient:104']?.winningRev ?? '—'}
                  </text>
                  <text x="84" y="109" textAnchor="middle" fill="#64748b" fontSize="8.5">
                    Click to Toggle Wi-Fi
                  </text>
                </g>

                {/* Link Edge <-> Cluster */}
                <line
                  x1="184"
                  y1="118"
                  x2="265"
                  y2="118"
                  stroke={tablet.online ? '#38bdf8' : '#f43f5e'}
                  strokeWidth="2.4"
                  strokeDasharray={tablet.online ? 'none' : '6 4'}
                />
                <text
                  x="224"
                  y="107"
                  textAnchor="middle"
                  fill={tablet.online ? '#7dd3fc' : '#fda4af'}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tablet.online ? '_changes' : 'CUT'}
                </text>

                {/* Cluster Frame */}
                <rect
                  x="266"
                  y="14"
                  width="358"
                  height="218"
                  rx="18"
                  fill="#0b1222"
                  stroke="#f43f5e"
                  strokeOpacity="0.38"
                  strokeDasharray="5 4"
                />
                <text x="445" y="34" textAnchor="middle" fill="#fda4af" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  COUCHDB CLUSTER (Q=4, N=3, W=2, R=2)
                </text>

                {/* 3 Clickable Cluster Nodes */}
                {sandbox.cluster.nodes.map((node, idx) => {
                  const positions = [
                    { x: 286, y: 48 },
                    { x: 462, y: 48 },
                    { x: 374, y: 138 },
                  ];
                  const pos = positions[idx];
                  const isCoord = sandbox.lastClusterOp?.coordinatorId === node.id;
                  const docCount = Object.keys(node.storedDocs).length;
                  return (
                    <motion.g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => setSandbox((prev) => sandboxToggleNode(prev, node.id))}
                      className="cursor-pointer"
                      whileHover={{ scale: 1.02 }}
                    >
                      <rect
                        width="144"
                        height="76"
                        rx="12"
                        fill={node.alive ? '#111827' : '#2d0a14'}
                        stroke={!node.alive ? '#f43f5e' : isCoord ? '#fbbf24' : '#38bdf8'}
                        strokeWidth={isCoord || !node.alive ? 2 : 1.4}
                        strokeDasharray={!node.alive ? '5 3' : 'none'}
                      />
                      <circle cx="15" cy="18" r="4.5" fill={node.alive ? '#10b981' : '#f43f5e'} />
                      <text x="26" y="22" fill="#f8fafc" fontSize="11" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                        {node.id}
                      </text>
                      <text
                        x="132"
                        y="22"
                        textAnchor="end"
                        fill={!node.alive ? '#fda4af' : isCoord ? '#fbbf24' : '#64748b'}
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {!node.alive ? 'DEAD' : isCoord ? 'COORD' : 'PEER'}
                      </text>
                      <text x="14" y="43" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                        Docs: {docCount} · {node.region}
                      </text>
                      <text x="72" y="64" textAnchor="middle" fill={node.alive ? '#64748b' : '#fda4af'} fontSize="8.5">
                        {node.alive ? 'Click to Kill' : 'Click to Revive'}
                      </text>
                    </motion.g>
                  );
                })}
              </svg>
            </div>

            {/* Unified Control Deck */}
            <div className="mt-4 space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <input
                  value={docIdInput}
                  onChange={(e) => setDocIdInput(e.target.value)}
                  placeholder="Custom _id (e.g. order:42)"
                  className="w-48 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-rose-400 focus:outline-none"
                />
                <ActionButton variant="primary" icon={<Send className="h-3.5 w-3.5" />} onClick={handleWrite}>
                  PUT Doc
                </ActionButton>
                <ActionButton variant="sky" icon={<Search className="h-3.5 w-3.5" />} onClick={handleRead}>
                  GET Doc
                </ActionButton>
                <ActionButton
                  variant={tablet.online ? 'amber' : 'emerald'}
                  icon={tablet.online ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                  onClick={() => setSandbox((prev) => sandboxToggleEdgeOffline(prev))}
                >
                  {tablet.online ? 'Edge Offline' : 'Edge Online'}
                </ActionButton>
                <ActionButton
                  variant="emerald"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => setSandbox((prev) => sandboxSyncEdge(prev))}
                >
                  Sync Edge ↔ Cloud
                </ActionButton>
              </div>

              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant="rose"
                  icon={<Power className="h-3.5 w-3.5" />}
                  onClick={() => setSandbox((prev) => sandboxToggleNode(prev, 'couch-2'))}
                >
                  {sandbox.cluster.nodes[1].alive ? 'Kill couch-2' : 'Revive couch-2'}
                </ActionButton>
                <ActionButton
                  variant="emerald"
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => setSandbox((prev) => sandboxCompact(prev))}
                >
                  Compact Disk ({storageMetrics.fragmentationPercent}% bloat)
                </ActionButton>
                <ActionButton
                  variant="violet"
                  icon={<Layers className="h-3.5 w-3.5" />}
                  onClick={() => setSandbox((prev) => sandboxAddProductAndQueryView(prev))}
                >
                  +1 Doc &amp; Incremental View
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setSandbox(createSandboxState());
                    setLogFilter('ALL');
                  }}
                >
                  Reset
                </ActionButton>
              </div>
            </div>
          </PanelCard>

          {/* Telemetry Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <MetricTile
              label="Live Nodes"
              value={`${liveNodes}/3`}
              hint="Masterless peers"
              accent={liveNodes === 3 ? 'text-emerald-300' : 'text-amber-300'}
            />
            <MetricTile
              label="Disk Bloat"
              value={`${storageMetrics.fragmentationPercent}%`}
              hint={`${(storageMetrics.totalBytes / 1024).toFixed(1)} KB .couch`}
              accent={storageMetrics.fragmentationPercent > 40 ? 'text-amber-300' : 'text-sky-300'}
            />
            <MetricTile
              label="Conflicts"
              value={conflictCount}
              hint="Revision tree leaves"
              accent={conflictCount > 0 ? 'text-amber-300' : 'text-emerald-300'}
            />
            <MetricTile
              label="View lastSeq"
              value={sandbox.viewIndex.lastIndexedSeq}
              hint={`${sandbox.viewIndex.totalMapCalls} total map()`}
              accent="text-violet-300"
            />
          </div>
        </div>

        {/* Right: Color-Coded Live Event Log */}
        <PanelCard
          title="Live Color-Coded Engine Event Log"
          subtitle="Every HTTP request, CRC32 shard lookup, append-only commit, replication step, and fault appears live."
          badge={<StatusPill color="sky">{sandbox.events.length} EVENTS</StatusPill>}
          className="lg:col-span-5"
        >
          <EventLogPanel
            events={sandbox.events}
            activeFilter={logFilter}
            onFilterChange={setLogFilter}
          />
        </PanelCard>
      </div>
    </div>
  );
}
