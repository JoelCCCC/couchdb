import { motion } from 'framer-motion';
import {
  Cloud,
  Globe,
  HardDrive,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, MetricTile, PanelCard, StatusPill } from '../components/ui/Primitives';

interface PulsePacket {
  id: number;
  from: 'web' | 'mobile' | 'edge';
  toNode: number;
  label: string;
  color: string;
}

const SUPERPOWERS = [
  {
    icon: Globe,
    title: 'Native HTTP & JSON API',
    color: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
    desc: 'Zero proprietary drivers. Every document is a JSON URL you can PUT, GET, or curl directly over standard HTTP.',
  },
  {
    icon: RefreshCw,
    title: 'Offline-First Multi-Master Sync',
    color: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    desc: 'Phones, browsers (PouchDB), and remote datacenters accept writes offline and converge cleanly on reconnect.',
  },
  {
    icon: ShieldCheck,
    title: 'Lock-Free MVCC & Revision Trees',
    color: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
    desc: 'Readers never block writers. Every update generates a `_rev` token; concurrent offline edits become explicit branches.',
  },
  {
    icon: HardDrive,
    title: 'Crash-Proof Append-Only Storage',
    color: 'text-rose-300 border-rose-500/30 bg-rose-500/10',
    desc: 'Data is only appended at the end of `.couch` files — sudden power loss requires zero WAL replay or repair.',
  },
];

const ADOPTERS = [
  {
    name: 'IBM Cloudant',
    role: 'Managed Global DBaaS',
    detail: 'Built directly on Apache CouchDB, powering massive multi-region enterprise JSON workloads.',
  },
  {
    name: 'Medic Mobile',
    role: 'Rural Offline Healthcare',
    detail: 'Health workers record patient visits offline on Android tablets and sync via CouchDB when reaching signal.',
  },
  {
    name: 'BBC & Media Platforms',
    role: 'High-Availability Content',
    detail: 'Distributes dynamic metadata and editorial JSON feeds across resilient HTTP-native clusters.',
  },
  {
    name: 'npm Registry (Origins)',
    role: 'Package Metadata Pioneer',
    detail: 'Famously scaled the early JavaScript ecosystem using CouchDB replication & `_changes` feeds.',
  },
  {
    name: 'Apple & Enterprise Edge',
    role: 'Disconnected Field Sync',
    detail: 'Inspires offline-first local database architectures syncing millions of devices to the cloud.',
  },
];

export function Chapter1MeetCouchDB() {
  const [mobileOffline, setMobileOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState(0);
  const [totalRequests, setTotalRequests] = useState(14);
  const [docsSynced, setDocsSynced] = useState(8);
  const [lastHttpLine, setLastHttpLine] = useState(
    'PUT /orders/order:42 HTTP/1.1  →  201 Created  {"ok":true,"rev":"1-9c6529"}',
  );
  const [packets, setPackets] = useState<PulsePacket[]>([]);

  const firePacket = (from: PulsePacket['from'], label: string, color: string, toNode: number) => {
    const id = Date.now() + Math.floor(Math.random() * 10000);
    setPackets((prev) => [...prev.slice(-6), { id, from, toNode, label, color }]);
    setTimeout(() => {
      setPackets((prev) => prev.filter((p) => p.id !== id));
    }, 1150);
  };

  const handleHttpPut = () => {
    const nextNum = totalRequests + 1;
    setTotalRequests(nextNum);
    setLastHttpLine(
      `PUT /shop/order:${nextNum} HTTP/1.1  →  201 Created  {"ok":true,"rev":"1-${(nextNum * 7919).toString(16).slice(0, 6)}"}`,
    );
    firePacket('web', `PUT order:${nextNum}`, '#38bdf8', nextNum % 3);
  };

  const handleHttpGet = () => {
    const nextNum = totalRequests + 1;
    setTotalRequests(nextNum);
    setLastHttpLine(
      `GET /shop/order:${Math.max(1, nextNum - 3)} HTTP/1.1  →  200 OK  ETag: "2-a7c4e1" (0 locks)`,
    );
    firePacket('edge', 'GET 200 OK', '#10b981', (nextNum + 1) % 3);
  };

  const handleMobileWrite = () => {
    if (mobileOffline) {
      setOfflineQueue((q) => q + 1);
      setLastHttpLine(
        `[PouchDB Local] PUT /local/visit:${offlineQueue + 1} → 201 Saved Offline (queued for sync)`,
      );
      return;
    }
    const nextNum = totalRequests + 1;
    setTotalRequests(nextNum);
    setDocsSynced((s) => s + 1);
    setLastHttpLine(
      `POST /_bulk_docs HTTP/1.1  →  201 Synced mobile doc visit:${nextNum} to Cluster`,
    );
    firePacket('mobile', 'SYNC PUT', '#f59e0b', 1);
  };

  const handleToggleMobile = () => {
    if (mobileOffline && offlineQueue > 0) {
      const flushed = offlineQueue;
      setMobileOffline(false);
      setOfflineQueue(0);
      setDocsSynced((s) => s + flushed);
      setTotalRequests((r) => r + flushed);
      setLastHttpLine(
        `POST /_revs_diff + /_bulk_docs  →  Auto-synced ${flushed} offline PouchDB write(s) cleanly!`,
      );
      firePacket('mobile', `SYNC x${flushed}`, '#10b981', 1);
    } else {
      setMobileOffline((prev) => !prev);
      setLastHttpLine(
        !mobileOffline
          ? 'Mobile entered Airplane Mode — PouchDB stays 100% writable locally!'
          : 'Mobile reconnected — CouchDB HTTP replication channel active.',
      );
    }
  };

  const handleTrafficBurst = () => {
    setTotalRequests((r) => r + 3);
    setDocsSynced((s) => s + 1);
    setLastHttpLine(
      'BURST: Web PUT + Edge GET + Peer Replication across all 3 masterless CouchDB nodes!',
    );
    firePacket('web', 'PUT JSON', '#38bdf8', 0);
    setTimeout(() => firePacket('edge', 'GET JSON', '#a855f7', 2), 180);
    if (!mobileOffline) {
      setTimeout(() => firePacket('mobile', 'SYNC', '#10b981', 1), 340);
    }
  };

  const sourceCoords: Record<PulsePacket['from'], { x: number; y: number }> = {
    web: { x: 170, y: 78 },
    mobile: { x: 170, y: 175 },
    edge: { x: 170, y: 272 },
  };
  const nodeCoords = [
    { x: 560, y: 80, name: 'couch-1' },
    { x: 675, y: 175, name: 'couch-2' },
    { x: 560, y: 270, name: 'couch-3' },
  ];

  return (
    <div className="space-y-5">
      {/* Hero Interactive Workload Diagram */}
      <PanelCard
        title="Live Architecture: The Database That Speaks HTTP"
        subtitle="Click the live workload buttons to see Web, Offline Mobile (PouchDB), and IoT Edge talk directly to a masterless CouchDB cluster."
        badge={
          <StatusPill color={mobileOffline ? 'amber' : 'emerald'}>
            {mobileOffline ? `MOBILE OFFLINE (${offlineQueue} QUEUED)` : 'ALL LINKS SYNCED'}
          </StatusPill>
        }
      >
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Animated Inline SVG */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
            <svg
              viewBox="0 0 800 345"
              className="h-auto w-full"
              role="img"
              aria-label="Animated Apache CouchDB HTTP and offline sync workload diagram"
            >
              <defs>
                <linearGradient id="clusterBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e293b" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
                </linearGradient>
                <filter id="glowSky" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Cluster Enclosure */}
              <rect
                x="455"
                y="24"
                width="315"
                height="298"
                rx="22"
                fill="url(#clusterBg)"
                stroke="#f43f5e"
                strokeOpacity="0.4"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <text
                x="612"
                y="46"
                textAnchor="middle"
                fill="#fda4af"
                fontSize="11"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                MASTERLESS COUCHDB CLUSTER (HTTP :5984)
              </text>

              {/* HTTP Wire Connections */}
              <line x1="170" y1="78" x2="515" y2="80" stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="2" />
              <line
                x1="170"
                y1="175"
                x2="625"
                y2="175"
                stroke={mobileOffline ? '#f43f5e' : '#10b981'}
                strokeOpacity={mobileOffline ? '0.65' : '0.45'}
                strokeWidth="2"
                strokeDasharray={mobileOffline ? '7 6' : 'none'}
              />
              <line x1="170" y1="272" x2="515" y2="270" stroke="#a855f7" strokeOpacity="0.4" strokeWidth="2" />

              {/* HTTP Labels on wires */}
              <rect x="275" y="64" width="118" height="22" rx="6" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.4" />
              <text x="334" y="79" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontFamily="JetBrains Mono, monospace">
                PUT / GET JSON
              </text>

              <rect
                x="262"
                y="162"
                width="144"
                height="24"
                rx="6"
                fill="#0f172a"
                stroke={mobileOffline ? '#f43f5e' : '#10b981'}
                strokeOpacity="0.6"
              />
              <text
                x="334"
                y="178"
                textAnchor="middle"
                fill={mobileOffline ? '#fda4af' : '#6ee7b7'}
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {mobileOffline ? 'AIRPLANE MODE (CUT)' : 'HTTP _changes SYNC'}
              </text>

              <rect x="275" y="258" width="118" height="22" rx="6" fill="#0f172a" stroke="#a855f7" strokeOpacity="0.4" />
              <text x="334" y="273" textAnchor="middle" fill="#d8b4fe" fontSize="10" fontFamily="JetBrains Mono, monospace">
                REST /_find
              </text>

              {/* Internal peer-to-peer mesh inside Cluster */}
              <line x1="560" y1="108" x2="645" y2="155" stroke="#fb7185" strokeOpacity="0.55" strokeWidth="1.8" strokeDasharray="4 4" />
              <line x1="645" y1="195" x2="560" y2="242" stroke="#fb7185" strokeOpacity="0.55" strokeWidth="1.8" strokeDasharray="4 4" />
              <line x1="560" y1="112" x2="560" y2="238" stroke="#fb7185" strokeOpacity="0.55" strokeWidth="1.8" strokeDasharray="4 4" />

              {/* Animated Background Internal Sync Pulse */}
              <motion.circle
                r="4"
                fill="#fb7185"
                animate={{ cx: [560, 645, 560, 560], cy: [108, 175, 242, 108] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'linear' }}
              />

              {/* Client 1: Web App */}
              <g transform="translate(26, 46)">
                <rect width="146" height="64" rx="14" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
                <text x="16" y="26" fill="#f8fafc" fontSize="12" fontWeight="700">
                  Web Browser
                </text>
                <text x="16" y="45" fill="#7dd3fc" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  fetch(&quot;/shop/doc&quot;)
                </text>
              </g>

              {/* Client 2: Mobile PouchDB */}
              <g transform="translate(26, 141)">
                <rect
                  width="146"
                  height="68"
                  rx="14"
                  fill="#0f172a"
                  stroke={mobileOffline ? '#f59e0b' : '#10b981'}
                  strokeWidth="1.8"
                />
                <text x="16" y="25" fill="#f8fafc" fontSize="12" fontWeight="700">
                  Mobile (PouchDB)
                </text>
                <text
                  x="16"
                  y="44"
                  fill={mobileOffline ? '#fcd34d' : '#6ee7b7'}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {mobileOffline ? `Local Queue: ${offlineQueue}` : 'Live Bi-Dir Sync'}
                </text>
                <circle
                  cx="132"
                  cy="18"
                  r="5"
                  fill={mobileOffline ? '#f59e0b' : '#10b981'}
                />
              </g>

              {/* Client 3: IoT / Field Edge */}
              <g transform="translate(26, 240)">
                <rect width="146" height="64" rx="14" fill="#0f172a" stroke="#a855f7" strokeWidth="1.5" />
                <text x="16" y="26" fill="#f8fafc" fontSize="12" fontWeight="700">
                  IoT / Edge Node
                </text>
                <text x="16" y="45" fill="#d8b4fe" fontSize="10" fontFamily="JetBrains Mono, monospace">
                  curl :5984/logs
                </text>
              </g>

              {/* 3 Masterless CouchDB Nodes */}
              {nodeCoords.map((nd, idx) => (
                <g key={nd.name} transform={`translate(${nd.x - 54}, ${nd.y - 28})`}>
                  <rect
                    width="108"
                    height="56"
                    rx="14"
                    fill="#111827"
                    stroke="#f43f5e"
                    strokeWidth="1.7"
                  />
                  <circle cx="16" cy="20" r="4.5" fill="#10b981" />
                  <text x="28" y="24" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    {nd.name}
                  </text>
                  <text x="14" y="43" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    Peer #{idx + 1} · .couch
                  </text>
                </g>
              ))}

              {/* Animated In-Flight HTTP Packets */}
              {packets.map((pkt) => {
                const start = sourceCoords[pkt.from];
                const end = nodeCoords[pkt.toNode];
                return (
                  <motion.g
                    key={pkt.id}
                    initial={{ x: start.x, y: start.y, opacity: 0.95, scale: 0.9 }}
                    animate={{ x: end.x - 45, y: end.y, opacity: [1, 1, 0], scale: [1, 1.08, 0.95] }}
                    transition={{ duration: 1.05, ease: 'easeInOut' }}
                  >
                    <rect
                      x="-40"
                      y="-13"
                      width="84"
                      height="24"
                      rx="12"
                      fill={pkt.color}
                      filter="url(#glowSky)"
                    />
                    <text
                      x="2"
                      y="3"
                      textAnchor="middle"
                      fill="#020617"
                      fontSize="9.5"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pkt.label}
                    </text>
                  </motion.g>
                );
              })}
            </svg>

            {/* Live HTTP Wire Readout */}
            <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-sky-300">
              <Cloud className="h-4 w-4 shrink-0 text-rose-400" />
              <span className="truncate">{lastHttpLine}</span>
            </div>
          </div>

          {/* Interactive Demo Controls */}
          <div className="flex flex-col justify-between gap-3 lg:col-span-4">
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Classroom Controls
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionButton variant="sky" icon={<Send className="h-3.5 w-3.5" />} onClick={handleHttpPut}>
                  Fire HTTP PUT
                </ActionButton>
                <ActionButton variant="emerald" icon={<Zap className="h-3.5 w-3.5" />} onClick={handleHttpGet}>
                  Fire HTTP GET
                </ActionButton>
                <ActionButton
                  variant={mobileOffline ? 'emerald' : 'amber'}
                  icon={mobileOffline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                  onClick={handleToggleMobile}
                  className="col-span-2"
                >
                  {mobileOffline
                    ? `Reconnect Mobile & Auto-Sync (${offlineQueue})`
                    : 'Toggle Mobile Offline (Airplane Mode)'}
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  icon={<Smartphone className="h-3.5 w-3.5" />}
                  onClick={handleMobileWrite}
                  className="col-span-2"
                >
                  {mobileOffline ? 'Write on Offline Phone (PouchDB)' : 'Write from Mobile Phone'}
                </ActionButton>
                <ActionButton
                  variant="primary"
                  icon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={handleTrafficBurst}
                  className="col-span-2"
                >
                  Trigger Multi-Client Traffic Burst
                </ActionButton>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <MetricTile
                label="HTTP Ops"
                value={totalRequests}
                hint="Plain REST JSON"
                accent="text-sky-300"
              />
              <MetricTile
                label="Docs Synced"
                value={docsSynced}
                hint={mobileOffline ? `${offlineQueue} waiting` : 'Converged'}
                accent="text-emerald-300"
              />
            </div>
          </div>
        </div>
      </PanelCard>

      {/* 4 Superpowers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SUPERPOWERS.map((sp) => {
          const Icon = sp.icon;
          return (
            <div
              key={sp.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 transition hover:border-slate-700"
            >
              <div className={`inline-flex rounded-xl border p-2 ${sp.color}`}>
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-white">{sp.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{sp.desc}</p>
            </div>
          );
        })}
      </div>

      {/* Real-World Adopters */}
      <PanelCard
        title="Who Uses Apache CouchDB in the Real World?"
        subtitle="Proven everywhere reliability, HTTP simplicity, and offline-first sync matter."
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {ADOPTERS.map((adopter) => (
            <div
              key={adopter.name}
              className="rounded-xl border border-slate-800/90 bg-slate-950/75 p-3"
            >
              <div className="text-xs font-extrabold text-rose-300">{adopter.name}</div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">{adopter.role}</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{adopter.detail}</p>
            </div>
          ))}
        </div>
      </PanelCard>
    </div>
  );
}
