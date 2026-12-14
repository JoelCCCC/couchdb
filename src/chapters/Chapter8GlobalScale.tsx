import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Globe2,
  Radio,
  ShieldAlert,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, PanelCard, StatusPill } from '../components/ui/Primitives';

interface UseCaseCard {
  id: string;
  title: string;
  verdict: 'great' | 'caution' | 'avoid';
  verdictLabel: string;
  summary: string;
  why: string;
  alternative?: string;
}

const USE_CASES: UseCaseCard[] = [
  {
    id: 'rural-health',
    title: 'Offline Rural Healthcare / Field Inspections',
    verdict: 'great',
    verdictLabel: 'GREAT FIT',
    summary: 'Medics record patient visits on tablets with zero cell coverage and sync back to regional clinics.',
    why: 'Built-in PouchDB ↔ CouchDB multi-master sync handles flaky networks effortlessly while keeping explicit conflict records instead of silently dropping patient notes.',
  },
  {
    id: 'local-first-app',
    title: 'Local-First Browser / Desktop Collaborative Apps',
    verdict: 'great',
    verdictLabel: 'GREAT FIT',
    summary: 'Offline-capable note-taking, CRM, or point-of-sale web apps that feel instantaneous with zero network spinner.',
    why: 'App reads/writes directly to local browser PouchDB (0ms latency) and replicates asynchronously to CouchDB over HTTPS.',
  },
  {
    id: 'edge-ships',
    title: 'Cruise Ships, Planes & Remote Retail Stores',
    verdict: 'great',
    verdictLabel: 'GREAT FIT',
    summary: 'Each ship or branch store runs a local CouchDB cluster and syncs with HQ when satellite/WAN returns.',
    why: 'True active-active multi-region replication with checkpointed resumption means zero lost sales during WAN outages.',
  },
  {
    id: 'content-catalog',
    title: 'Multi-Region JSON Content & Configuration Feeds',
    verdict: 'caution',
    verdictLabel: 'GOOD WITH CARE',
    summary: 'Globally replicated product catalogs or editorial metadata served over HTTP.',
    why: 'Works very well when data is mostly read/document-oriented, provided you design Mango/MapReduce indexes upfront and schedule compaction.',
  },
  {
    id: 'stock-ledger',
    title: 'High-Frequency Bank Transfers / Stock Exchange Ledger',
    verdict: 'avoid',
    verdictLabel: 'WRONG TOOL',
    summary: 'Strict multi-account atomic debits/credits where double-spending is legally unacceptable.',
    why: 'CouchDB has NO multi-document ACID transactions and favors Availability (AP) over strict global serializability.',
    alternative: 'Use PostgreSQL, CockroachDB, or Google Spanner.',
  },
  {
    id: 'bi-joins',
    title: 'Ad-Hoc 8-Table Relational BI Analytics & Joins',
    verdict: 'avoid',
    verdictLabel: 'WRONG TOOL',
    summary: 'Analysts running unpredictable multi-table SQL joins and aggregations across billions of rows.',
    why: 'CouchDB does not support SQL joins; views must be pre-defined in design documents and duplicate storage for complex cross-entity queries.',
    alternative: 'Use PostgreSQL, Snowflake, DuckDB, or ClickHouse.',
  },
];

export function Chapter8GlobalScale() {
  const [euOnline, setEuOnline] = useState(true);
  const [edgeOnline, setEdgeOnline] = useState(true);
  const [waveTick, setWaveTick] = useState(1);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('rural-health');

  const selectedCase = USE_CASES.find((c) => c.id === selectedCaseId) ?? USE_CASES[0];

  const triggerWriteWave = () => {
    setWaveTick((t) => t + 1);
  };

  return (
    <div className="space-y-5">
      {/* Global Multi-Region + Offline Edge Architecture SVG */}
      <PanelCard
        title="Global Multi-Region + Edge-to-Cloud Architecture"
        subtitle="Active-active HTTP replication connects continents AND disconnected edge devices (ships, clinics, browsers) into one resilient mesh."
        badge={
          <StatusPill color={!euOnline || !edgeOnline ? 'amber' : 'emerald'}>
            {!euOnline
              ? 'EU-WEST OUTAGE — GLOBAL TRAFFIC REROUTED'
              : !edgeOnline
                ? 'EDGE FIELD DEVICES IN AUTONOMOUS OFFLINE MODE'
                : 'ALL REGIONS & EDGE NODES SYNCING'}
          </StatusPill>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <ActionButton
            variant="primary"
            icon={<Radio className="h-3.5 w-3.5" />}
            onClick={triggerWriteWave}
          >
            Trigger Global Write Wave
          </ActionButton>
          <ActionButton
            variant={euOnline ? 'rose' : 'emerald'}
            icon={euOnline ? <ShieldAlert className="h-3.5 w-3.5" /> : <Globe2 className="h-3.5 w-3.5" />}
            onClick={() => setEuOnline((prev) => !prev)}
          >
            {euOnline ? 'Cut EU-West Region (Simulate Outage)' : 'Restore EU-West & Auto-Catchup'}
          </ActionButton>
          <ActionButton
            variant={edgeOnline ? 'amber' : 'emerald'}
            icon={edgeOnline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
            onClick={() => setEdgeOnline((prev) => !prev)}
          >
            {edgeOnline ? 'Disconnect Edge Fleet (Satellite Cut)' : 'Reconnect Edge Fleet'}
          </ActionButton>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            viewBox="0 0 860 275"
            className="h-auto w-full"
            role="img"
            aria-label="Global multi-region and edge CouchDB architecture"
          >
            {/* Subtle stylized world grid */}
            <g stroke="#1e293b" strokeWidth="1" opacity="0.55">
              {[50, 100, 150, 200, 250].map((y) => (
                <line key={y} x1="18" y1={y} x2="842" y2={y} />
              ))}
              {[120, 260, 430, 600, 740].map((x) => (
                <line key={x} x1={x} y1="18" x2={x} y2="258" />
              ))}
            </g>

            {/* Cross-region Replication Links */}
            <path
              d="M 215 92 Q 325 36 420 82"
              fill="none"
              stroke={euOnline ? '#38bdf8' : '#f43f5e'}
              strokeWidth="2.2"
              strokeDasharray={euOnline ? 'none' : '7 5'}
            />
            <path
              d="M 520 82 Q 615 36 665 110"
              fill="none"
              stroke={euOnline ? '#38bdf8' : '#f43f5e'}
              strokeWidth="2.2"
              strokeDasharray={euOnline ? 'none' : '7 5'}
            />
            <path
              d="M 215 112 Q 445 190 655 130"
              fill="none"
              stroke="#10b981"
              strokeWidth="2"
              strokeOpacity="0.65"
            />

            {/* Edge-to-Cloud Sync Links */}
            <line
              x1="155"
              y1="205"
              x2="155"
              y2="132"
              stroke={edgeOnline ? '#10b981' : '#f59e0b'}
              strokeWidth="2.2"
              strokeDasharray={edgeOnline ? '4 3' : '7 5'}
            />
            <line
              x1="715"
              y1="205"
              x2="715"
              y2="156"
              stroke={edgeOnline ? '#10b981' : '#f59e0b'}
              strokeWidth="2.2"
              strokeDasharray={edgeOnline ? '4 3' : '7 5'}
            />

            {/* Animated Write Wave Pulses */}
            <motion.circle
              key={`us-ap-${waveTick}`}
              r="5.5"
              fill="#10b981"
              initial={{ cx: 215, cy: 112, opacity: 1 }}
              animate={{ cx: 655, cy: 130, opacity: [1, 1, 0] }}
              transition={{ duration: 1.2, ease: 'easeInOut' }}
            />
            {euOnline && (
              <>
                <motion.circle
                  key={`us-eu-${waveTick}`}
                  r="5.5"
                  fill="#38bdf8"
                  initial={{ cx: 215, cy: 92, opacity: 1 }}
                  animate={{ cx: 420, cy: 82, opacity: [1, 1, 0] }}
                  transition={{ duration: 0.9, ease: 'easeInOut' }}
                />
                <motion.circle
                  key={`eu-ap-${waveTick}`}
                  r="5.5"
                  fill="#38bdf8"
                  initial={{ cx: 520, cy: 82, opacity: 1 }}
                  animate={{ cx: 665, cy: 110, opacity: [1, 1, 0] }}
                  transition={{ duration: 0.9, delay: 0.4, ease: 'easeInOut' }}
                />
              </>
            )}
            {edgeOnline && (
              <motion.circle
                key={`edge-us-${waveTick}`}
                r="5"
                fill="#fbbf24"
                initial={{ cx: 155, cy: 205, opacity: 1 }}
                animate={{ cx: 155, cy: 132, opacity: [1, 1, 0] }}
                transition={{ duration: 0.85 }}
              />
            )}

            {/* Region 1: US-East */}
            <g transform="translate(75, 58)">
              <rect width="160" height="74" rx="14" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.8" />
              <circle cx="16" cy="20" r="5" fill="#10b981" />
              <text x="28" y="24" fill="#f8fafc" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                US-EAST Cluster
              </text>
              <text x="14" y="44" fill="#7dd3fc" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                3 Nodes · Active-Active
              </text>
              <text x="14" y="61" fill="#94a3b8" fontSize="9">
                Latency: 12ms · Writes OK
              </text>
            </g>

            {/* Region 2: EU-West */}
            <g transform="translate(385, 42)">
              <rect
                width="160"
                height="74"
                rx="14"
                fill={euOnline ? '#0f172a' : '#2d0a14'}
                stroke={euOnline ? '#a855f7' : '#f43f5e'}
                strokeWidth="2"
                strokeDasharray={euOnline ? 'none' : '6 4'}
              />
              <circle cx="16" cy="20" r="5" fill={euOnline ? '#10b981' : '#f43f5e'} />
              <text x="28" y="24" fill="#f8fafc" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                EU-WEST Cluster
              </text>
              <text x="14" y="44" fill={euOnline ? '#d8b4fe' : '#fda4af'} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {euOnline ? '3 Nodes · Syncing' : 'REGION UNREACHABLE'}
              </text>
              <text x="14" y="61" fill="#94a3b8" fontSize="9">
                {euOnline ? 'Latency: 16ms · Writes OK' : 'Users fail over to US/AP'}
              </text>
            </g>

            {/* Region 3: AP-South */}
            <g transform="translate(635, 82)">
              <rect width="165" height="74" rx="14" fill="#0f172a" stroke="#10b981" strokeWidth="1.8" />
              <circle cx="16" cy="20" r="5" fill="#10b981" />
              <text x="28" y="24" fill="#f8fafc" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                AP-SOUTH Cluster
              </text>
              <text x="14" y="44" fill="#6ee7b7" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                3 Nodes · Active-Active
              </text>
              <text x="14" y="61" fill="#94a3b8" fontSize="9">
                Latency: 19ms · Writes OK
              </text>
            </g>

            {/* Edge Fleet Left: Rural Clinics & Browsers */}
            <g transform="translate(55, 204)">
              <rect
                width="210"
                height="54"
                rx="12"
                fill="#0f172a"
                stroke={edgeOnline ? '#10b981' : '#f59e0b'}
                strokeWidth="1.6"
              />
              <text x="14" y="22" fill="#f8fafc" fontSize="11" fontWeight="700">
                PouchDB Mobile &amp; Browser Fleet
              </text>
              <text
                x="14"
                y="40"
                fill={edgeOnline ? '#6ee7b7' : '#fcd34d'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {edgeOnline ? 'Bi-dir HTTPS sync active' : 'Autonomous Offline Writes OK!'}
              </text>
            </g>

            {/* Edge Fleet Right: Ships / Remote Retail */}
            <g transform="translate(600, 204)">
              <rect
                width="225"
                height="54"
                rx="12"
                fill="#0f172a"
                stroke={edgeOnline ? '#10b981' : '#f59e0b'}
                strokeWidth="1.6"
              />
              <text x="14" y="22" fill="#f8fafc" fontSize="11" fontWeight="700">
                Edge Gateways (Ships / Clinics)
              </text>
              <text
                x="14"
                y="40"
                fill={edgeOnline ? '#6ee7b7' : '#fcd34d'}
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {edgeOnline ? 'Checkpointed _changes sync' : 'Local CouchDB serving 0ms'}
              </text>
            </g>
          </svg>
        </div>
      </PanelCard>

      {/* Interactive "When to Use vs. When NOT to Use" Decision Matrix */}
      <PanelCard
        title='Engineering Decision Matrix: When to Use vs. When NOT to Use CouchDB'
        subtitle="Click any real-world scenario below to reveal the architectural verdict and plain-English reasoning."
      >
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-7">
            {USE_CASES.map((uc) => {
              const isSelected = uc.id === selectedCaseId;
              const badgeStyle =
                uc.verdict === 'great'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : uc.verdict === 'caution'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-300';

              return (
                <button
                  key={uc.id}
                  type="button"
                  onClick={() => setSelectedCaseId(uc.id)}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-rose-400/70 bg-slate-800/90 shadow-lg'
                      : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${badgeStyle}`}
                    >
                      {uc.verdictLabel}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-100">{uc.title}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{uc.summary}</p>
                </button>
              );
            })}
          </div>

          {/* Detailed Verdict Card */}
          <div className="lg:col-span-5">
            <div
              className={`h-full rounded-2xl border p-5 ${
                selectedCase.verdict === 'great'
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : selectedCase.verdict === 'caution'
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : 'border-rose-500/40 bg-rose-950/20'
              }`}
            >
              <div className="flex items-center gap-2">
                {selectedCase.verdict === 'great' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : selectedCase.verdict === 'caution' ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-400" />
                )}
                <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-white">
                  {selectedCase.verdictLabel}
                </span>
              </div>

              <h4 className="mt-3 text-base font-extrabold text-white">
                {selectedCase.title}
              </h4>

              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {selectedCase.summary}
              </p>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Architectural Rationale
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                  {selectedCase.why}
                </p>
              </div>

              {selectedCase.alternative && (
                <div className="mt-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200">
                  <strong className="font-bold">Better Fit:</strong> {selectedCase.alternative}
                </div>
              )}
            </div>
          </div>
        </div>
      </PanelCard>
    </div>
  );
}
