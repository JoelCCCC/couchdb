import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Play, ShieldAlert, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { ActionButton, PanelCard, StatusPill } from '../components/ui/Primitives';

type ScenarioId = 'normal' | 'partition' | 'primary-crash';

interface DbOutcome {
  id: 'couchdb' | 'postgres' | 'mongodb' | 'cassandra';
  name: string;
  model: string;
  color: string;
  progress: number;
  status: 'ok' | 'degraded' | 'blocked';
  latencyLabel: string;
  explanation: string;
}

const SCENARIOS: Record<
  ScenarioId,
  {
    title: string;
    subtitle: string;
    outcomes: DbOutcome[];
  }
> = {
  normal: {
    title: 'Normal Online Write + Read',
    subtitle: 'All nodes healthy and connected. Every database commits cleanly.',
    outcomes: [
      {
        id: 'couchdb',
        name: 'Apache CouchDB',
        model: 'Document · AP · HTTP/JSON',
        color: '#f43f5e',
        progress: 94,
        status: 'ok',
        latencyLabel: '14ms · 201 Created',
        explanation: 'Stateless peer routes PUT to Q shard replicas; appends to .couch file.',
      },
      {
        id: 'postgres',
        name: 'PostgreSQL',
        model: 'Relational · CP · ACID SQL',
        color: '#38bdf8',
        progress: 97,
        status: 'ok',
        latencyLabel: '9ms · COMMIT OK',
        explanation: 'Single primary writes WAL and enforces strict ACID foreign keys.',
      },
      {
        id: 'mongodb',
        name: 'MongoDB',
        model: 'Document · CP · Primary-Secondary',
        color: '#10b981',
        progress: 95,
        status: 'ok',
        latencyLabel: '11ms · w:majority OK',
        explanation: 'Primary writes BSON to WiredTiger and replicates oplog to secondaries.',
      },
      {
        id: 'cassandra',
        name: 'Apache Cassandra',
        model: 'Wide-Column · AP · Ring',
        color: '#a855f7',
        progress: 98,
        status: 'ok',
        latencyLabel: '7ms · QUORUM OK',
        explanation: 'Append-only commit log + memtable write across consistent hash ring.',
      },
    ],
  },
  partition: {
    title: 'Network Partition / Offline Edge Client',
    subtitle: 'WAN link cuts! A remote client or secondary site tries to save data.',
    outcomes: [
      {
        id: 'couchdb',
        name: 'Apache CouchDB',
        model: 'Document · AP · Offline-First',
        color: '#f43f5e',
        progress: 96,
        status: 'ok',
        latencyLabel: '5ms · Local 201 + Sync Later',
        explanation: 'Local PouchDB/CouchDB peer accepts writes immediately; auto-syncs via _changes when healed!',
      },
      {
        id: 'postgres',
        name: 'PostgreSQL',
        model: 'Relational · CP · Single Primary',
        color: '#38bdf8',
        progress: 28,
        status: 'blocked',
        latencyLabel: 'BLOCKED · Read-Only Replica',
        explanation: 'Disconnected standby refuses writes to prevent split-brain ACID corruption.',
      },
      {
        id: 'mongodb',
        name: 'MongoDB',
        model: 'Document · CP · Raft Primary',
        color: '#10b981',
        progress: 32,
        status: 'blocked',
        latencyLabel: 'BLOCKED · No Primary Majority',
        explanation: 'Minority partition steps down to read-only; no built-in browser/edge sync protocol.',
      },
      {
        id: 'cassandra',
        name: 'Apache Cassandra',
        model: 'Wide-Column · AP · Server Ring',
        color: '#a855f7',
        progress: 72,
        status: 'degraded',
        latencyLabel: '18ms · LOCAL_ONE (Server Only)',
        explanation: 'Surviving datacenter writes with hinted handoff, but cannot embed offline inside phones/browsers.',
      },
    ],
  },
  'primary-crash': {
    title: 'Primary / Coordinator Node Sudden Crash',
    subtitle: 'A server loses power mid-traffic! Watch how each database reacts.',
    outcomes: [
      {
        id: 'couchdb',
        name: 'Apache CouchDB',
        model: 'Masterless · Append-Only',
        color: '#f43f5e',
        progress: 95,
        status: 'ok',
        latencyLabel: '0s Failover · Peerless Routing',
        explanation: 'No leader to elect! Another peer coordinates immediately; crashed node recovers instantly on reboot.',
      },
      {
        id: 'postgres',
        name: 'PostgreSQL',
        model: 'Single-Primary Failover',
        color: '#38bdf8',
        progress: 52,
        status: 'degraded',
        latencyLabel: '5–30s Pause · Promote Standby',
        explanation: 'Writes stall while Patroni/orchestrator detects failure and promotes a standby primary.',
      },
      {
        id: 'mongodb',
        name: 'MongoDB',
        model: 'Replica Set Election',
        color: '#10b981',
        progress: 62,
        status: 'degraded',
        latencyLabel: '2–12s Pause · Raft Election',
        explanation: 'Write requests pause briefly while remaining replica set nodes elect a new Primary.',
      },
      {
        id: 'cassandra',
        name: 'Apache Cassandra',
        model: 'Masterless Ring',
        color: '#a855f7',
        progress: 96,
        status: 'ok',
        latencyLabel: '0s Failover · Ring Peerless',
        explanation: 'Peer-to-peer ring keeps taking writes using hinted handoff for the downed node.',
      },
    ],
  },
};

const COMPARISON_ROWS = [
  {
    feature: 'Data Model',
    couchdb: 'JSON Documents + Attachments',
    postgres: 'Strict SQL Tables & Rows',
    mongodb: 'BSON Documents',
    cassandra: 'Wide-Column Partitions',
  },
  {
    feature: 'Wire Protocol',
    couchdb: 'Native HTTP / REST',
    postgres: 'Binary TCP (libpq)',
    mongodb: 'Binary Wire Protocol',
    cassandra: 'Binary CQL Protocol',
  },
  {
    feature: 'Concurrency',
    couchdb: 'Lock-Free MVCC + Rev Trees',
    postgres: 'Row Locks + MVCC',
    mongodb: 'Document Locks (WiredTiger)',
    cassandra: 'Last-Write-Wins (Timestamp)',
  },
  {
    feature: 'Offline / Edge Sync',
    couchdb: 'Built-in Multi-Master (PouchDB)',
    postgres: 'Not Built-In',
    mongodb: 'External Sync Service',
    cassandra: 'Datacenter-Only Replication',
  },
  {
    feature: 'CAP Bias',
    couchdb: 'AP (Eventual + Conflicts)',
    postgres: 'CP / CA (Strict ACID)',
    mongodb: 'CP (Primary Majority)',
    cassandra: 'AP (Tunable Quorum)',
  },
  {
    feature: 'Best Superpower',
    couchdb: 'Offline-first & flaky networks',
    postgres: 'Complex joins & money ledgers',
    mongodb: 'Rich ad-hoc doc queries',
    cassandra: 'Massive time-series write firehose',
  },
];

const CAP_POINTS = [
  {
    id: 'couchdb',
    label: 'CouchDB',
    x: 245,
    y: 196,
    color: '#f43f5e',
    note: 'AP (Availability + Partition Tolerance): Always accepts writes on any reachable peer or offline device; resolves divergence via deterministic revision trees.',
  },
  {
    id: 'cassandra',
    label: 'Cassandra',
    x: 218,
    y: 222,
    color: '#a855f7',
    note: 'AP (Tunable): Masterless ring favoring write availability; resolves conflicts via Last-Write-Wins timestamps (can silently drop concurrent updates).',
  },
  {
    id: 'postgres',
    label: 'PostgreSQL',
    x: 112,
    y: 112,
    color: '#38bdf8',
    note: 'CA / CP: Prioritizes strict ACID Consistency; refuses writes on disconnected replicas during a network partition.',
  },
  {
    id: 'mongodb',
    label: 'MongoDB',
    x: 92,
    y: 192,
    color: '#10b981',
    note: 'CP: Requires a majority partition with an elected Primary to accept writes, sacrificing minority availability.',
  },
];

export function Chapter2Comparison() {
  const [scenario, setScenario] = useState<ScenarioId>('partition');
  const [runCounter, setRunCounter] = useState(1);
  const [selectedCap, setSelectedCap] = useState<string>('couchdb');

  const activeScenario = SCENARIOS[scenario];
  const activeCapInfo = CAP_POINTS.find((p) => p.id === selectedCap) ?? CAP_POINTS[0];

  const selectScenario = (next: ScenarioId) => {
    setScenario(next);
    setRunCounter((c) => c + 1);
  };

  return (
    <div className="space-y-5">
      {/* Live Race Simulator */}
      <PanelCard
        title="Side-by-Side Live Race & Failure Test"
        subtitle={activeScenario.subtitle}
        badge={<StatusPill color="sky">SCENARIO: {activeScenario.title.toUpperCase()}</StatusPill>}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <ActionButton
            variant={scenario === 'normal' ? 'emerald' : 'secondary'}
            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            onClick={() => selectScenario('normal')}
          >
            1. Normal Write
          </ActionButton>
          <ActionButton
            variant={scenario === 'partition' ? 'rose' : 'secondary'}
            icon={<WifiOff className="h-3.5 w-3.5" />}
            onClick={() => selectScenario('partition')}
          >
            2. Network Partition / Offline
          </ActionButton>
          <ActionButton
            variant={scenario === 'primary-crash' ? 'amber' : 'secondary'}
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
            onClick={() => selectScenario('primary-crash')}
          >
            3. Primary Node Crash
          </ActionButton>
          <ActionButton
            variant="primary"
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={() => setRunCounter((c) => c + 1)}
            className="ml-auto"
          >
            Replay Race
          </ActionButton>
        </div>

        {/* Animated Race SVG */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            viewBox="0 0 860 270"
            className="h-auto w-full"
            role="img"
            aria-label="Live race comparing CouchDB, PostgreSQL, MongoDB, and Cassandra"
          >
            {/* Finish line */}
            <line
              x1="780"
              y1="14"
              x2="780"
              y2="255"
              stroke="#475569"
              strokeWidth="1.5"
              strokeDasharray="5 5"
            />
            <text
              x="780"
              y="11"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              COMMIT
            </text>

            {/* Partition wall overlay when scenario === 'partition' */}
            {scenario === 'partition' && (
              <g>
                <line
                  x1="360"
                  y1="18"
                  x2="360"
                  y2="255"
                  stroke="#f43f5e"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
                <rect x="302" y="2" width="118" height="18" rx="6" fill="#881337" />
                <text
                  x="361"
                  y="14"
                  textAnchor="middle"
                  fill="#fecdd3"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  NETWORK CUT!
                </text>
              </g>
            )}

            {activeScenario.outcomes.map((db, idx) => {
              const y = 32 + idx * 58;
              const barMaxW = 540;
              const targetW = Math.round((barMaxW * db.progress) / 100);
              const badgeColor =
                db.status === 'ok'
                  ? '#10b981'
                  : db.status === 'degraded'
                    ? '#f59e0b'
                    : '#f43f5e';

              return (
                <g key={`${db.id}-${runCounter}`} transform={`translate(0, ${y})`}>
                  {/* Label */}
                  <text x="14" y="16" fill="#f8fafc" fontSize="13" fontWeight="700">
                    {db.name}
                  </text>
                  <text
                    x="14"
                    y="33"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {db.model}
                  </text>

                  {/* Track */}
                  <rect
                    x="220"
                    y="4"
                    width={barMaxW}
                    height="26"
                    rx="13"
                    fill="#0f172a"
                    stroke="#1e293b"
                    strokeWidth="1.5"
                  />

                  {/* Animated Progress Fill */}
                  <motion.rect
                    x="220"
                    y="4"
                    height="26"
                    rx="13"
                    fill={db.color}
                    fillOpacity={db.status === 'blocked' ? 0.32 : 0.85}
                    initial={{ width: 16 }}
                    animate={{ width: targetW }}
                    transition={{ duration: 0.75, delay: idx * 0.08, ease: 'easeOut' }}
                  />

                  {/* Status Pill inside/right of bar */}
                  <text
                    x="234"
                    y="21"
                    fill="#ffffff"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {db.latencyLabel}
                  </text>

                  {/* Outcome dot */}
                  <circle cx="798" cy="17" r="7" fill={badgeColor} />
                  <text
                    x="814"
                    y="21"
                    fill={badgeColor}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {db.status === 'ok' ? 'PASS' : db.status === 'degraded' ? 'WAIT' : 'FAIL'}
                  </text>

                  {/* Bottom explanation */}
                  <text x="222" y="45" fill="#cbd5e1" fontSize="10.5">
                    {db.explanation}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </PanelCard>

      {/* Bottom Row: Comparison Table + Interactive CAP Triangle */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Comparison Matrix */}
        <PanelCard
          title="Feature-by-Feature Comparison"
          subtitle="High-level architectural contrasts students are asked about on exams."
          className="lg:col-span-7"
        >
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Dimension</th>
                  <th className="py-2 px-2 text-rose-300">CouchDB</th>
                  <th className="py-2 px-2 text-sky-300">PostgreSQL</th>
                  <th className="py-2 px-2 text-emerald-300">MongoDB</th>
                  <th className="py-2 pl-2 text-violet-300">Cassandra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature} className="hover:bg-slate-800/35">
                    <td className="py-2.5 pr-3 font-semibold text-slate-200">{row.feature}</td>
                    <td className="py-2.5 px-2 font-medium text-rose-200 bg-rose-500/5">
                      {row.couchdb}
                    </td>
                    <td className="py-2.5 px-2 text-slate-300">{row.postgres}</td>
                    <td className="py-2.5 px-2 text-slate-300">{row.mongodb}</td>
                    <td className="py-2.5 pl-2 text-slate-300">{row.cassandra}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>

        {/* Interactive CAP Triangle SVG */}
        <PanelCard
          title="Interactive CAP Theorem Triangle"
          subtitle="Click any database dot to inspect its distributed trade-off."
          className="lg:col-span-5"
        >
          <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-2">
            <svg viewBox="0 0 340 265" className="h-auto w-full" role="img" aria-label="CAP Theorem Triangle">
              {/* Triangle */}
              <polygon
                points="170,32 45,232 295,232"
                fill="#0f172a"
                stroke="#334155"
                strokeWidth="2"
              />
              {/* Edge labels */}
              <text x="170" y="20" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="800">
                CONSISTENCY (C)
              </text>
              <text x="38" y="252" textAnchor="start" fill="#f59e0b" fontSize="11" fontWeight="800">
                PARTITION TOL. (P)
              </text>
              <text x="302" y="252" textAnchor="end" fill="#10b981" fontSize="11" fontWeight="800">
                AVAILABILITY (A)
              </text>

              {/* Highlight AP edge */}
              <line x1="170" y1="232" x2="295" y2="232" stroke="#f43f5e" strokeWidth="3" strokeOpacity="0.45" />

              {CAP_POINTS.map((pt) => {
                const isSelected = pt.id === selectedCap;
                return (
                  <g
                    key={pt.id}
                    onClick={() => setSelectedCap(pt.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <motion.circle
                        cx={pt.x}
                        cy={pt.y}
                        r="18"
                        fill={pt.color}
                        fillOpacity="0.22"
                        stroke={pt.color}
                        strokeWidth="1.5"
                        animate={{ r: [15, 20, 15] }}
                        transition={{ duration: 1.8, repeat: Infinity }}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="8"
                      fill={pt.color}
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2 : 1}
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 13}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              <span>{activeCapInfo.label} Trade-Off</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {activeCapInfo.note}
            </p>
          </div>
        </PanelCard>
      </div>
    </div>
  );
}
