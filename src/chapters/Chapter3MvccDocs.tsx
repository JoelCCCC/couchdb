import { motion } from 'framer-motion';
import {
  AlertOctagon,
  CheckCircle2,
  FileJson,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, PanelCard, StatusPill } from '../components/ui/Primitives';
import {
  createMvccStore,
  deleteDocument,
  getDocument,
  type HttpResult,
  type JsonRecord,
  type MvccStore,
  putDocument,
} from '../sim';

function makeSeedStore(): MvccStore {
  const s0 = createMvccStore();
  const s1 = putDocument(
    s0,
    'order:42',
    { customer: 'Elena', item: 'Mechanical Keyboard', qty: 1, status: 'pending' },
    { author: 'seed', timestamp: 1 },
  ).store;
  return s1;
}

type RaceStage = 'idle' | 'both-read' | 'alice-saved' | 'bob-conflict' | 'bob-resolved';

export function Chapter3MvccDocs() {
  const [store, setStore] = useState<MvccStore>(() => makeSeedStore());
  const [docId, setDocId] = useState('order:42');
  const [itemText, setItemText] = useState('Mechanical Keyboard');
  const [statusText, setStatusText] = useState('shipped');
  const [qtyNum, setQtyNum] = useState(2);

  const [aliceRev, setAliceRev] = useState<string>(
    () => makeSeedStore().docs['order:42'].winningRev,
  );
  const [bobRev, setBobRev] = useState<string>(
    () => makeSeedStore().docs['order:42'].winningRev,
  );
  const [raceStage, setRaceStage] = useState<RaceStage>('idle');

  const [httpLog, setHttpLog] = useState<{
    request: string;
    response: HttpResult<JsonRecord>;
  }>(() => ({
    request: 'GET /shop/order:42 HTTP/1.1',
    response: getDocument(makeSeedStore(), 'order:42'),
  }));

  const currentTree = store.docs[docId];
  const currentWinner = currentTree ? currentTree.nodes[currentTree.winningRev] : null;
  const orderTree = store.docs['order:42'];
  const orderWinner = orderTree ? orderTree.nodes[orderTree.winningRev] : null;

  const handleCustomPut = () => {
    const cleanId = docId.trim() || 'order:99';
    const existing = store.docs[cleanId];
    const expectedRev =
      existing && !existing.nodes[existing.winningRev].deleted
        ? existing.winningRev
        : undefined;

    const payload: JsonRecord = {
      customer: 'Elena',
      item: itemText,
      qty: qtyNum,
      status: statusText,
    };

    const { store: nextStore, result } = putDocument(store, cleanId, payload, {
      expectedRev,
      author: 'custom-client',
    });
    setStore(nextStore);
    setHttpLog({
      request: `PUT /shop/${cleanId} HTTP/1.1\n${JSON.stringify(
        expectedRev ? { _rev: expectedRev, ...payload } : payload,
        null,
        2,
      )}`,
      response: result,
    });
  };

  const handleCustomGet = () => {
    const cleanId = docId.trim() || 'order:42';
    const res = getDocument(store, cleanId);
    setHttpLog({
      request: `GET /shop/${cleanId} HTTP/1.1`,
      response: res,
    });
  };

  const handleDeleteTombstone = () => {
    const cleanId = docId.trim() || 'order:42';
    const existing = store.docs[cleanId];
    const rev = existing?.winningRev ?? '1-missing';
    const { store: nextStore, result } = deleteDocument(store, cleanId, rev, 'client');
    setStore(nextStore);
    setHttpLog({
      request: `DELETE /shop/${cleanId}?rev=${rev} HTTP/1.1`,
      response: result,
    });
  };

  // Guided Alice vs Bob MVCC Race Condition Demo
  const handleSimulateRace = () => {
    const fresh = makeSeedStore();
    const rev1 = fresh.docs['order:42'].winningRev;
    setDocId('order:42');
    setAliceRev(rev1);
    setBobRev(rev1);

    // Step A: Alice updates cleanly with rev1 -> rev2
    const alicePut = putDocument(
      fresh,
      'order:42',
      { customer: 'Elena', item: 'Mechanical Keyboard', qty: 1, status: 'paid_by_alice' },
      { expectedRev: rev1, author: 'alice' },
    );

    // Step B: Bob submits STALE rev1 -> 409 Conflict!
    const bobPut = putDocument(
      alicePut.store,
      'order:42',
      { customer: 'Elena', item: 'Mechanical Keyboard', qty: 1, status: 'gift_wrap_by_bob' },
      { expectedRev: rev1, author: 'bob' },
    );

    setStore(bobPut.store);
    setAliceRev(alicePut.store.docs['order:42'].winningRev);
    setRaceStage('bob-conflict');
    setHttpLog({
      request: `PUT /shop/order:42 HTTP/1.1 (Bob sends STALE _rev)\n${JSON.stringify(
        { _rev: rev1, status: 'gift_wrap_by_bob' },
        null,
        2,
      )}`,
      response: bobPut.result,
    });
  };

  const handleBobRetry = () => {
    const tree = store.docs['order:42'];
    if (!tree) return;
    const latestRev = tree.winningRev;
    const latestData = tree.nodes[latestRev].data;

    const merged: JsonRecord = {
      ...latestData,
      giftWrap: true,
      status: 'paid_and_gift_wrapped',
    };
    const retry = putDocument(store, 'order:42', merged, {
      expectedRev: latestRev,
      author: 'bob',
    });

    setStore(retry.store);
    const rev3 = retry.store.docs['order:42'].winningRev;
    setBobRev(rev3);
    setAliceRev(rev3);
    setRaceStage('bob-resolved');
    setHttpLog({
      request: `PUT /shop/order:42 HTTP/1.1 (Bob retries with LATEST _rev)\n${JSON.stringify(
        { _rev: latestRev, ...merged },
        null,
        2,
      )}`,
      response: retry.result,
    });
  };

  const handleReset = () => {
    const fresh = makeSeedStore();
    const rev1 = fresh.docs['order:42'].winningRev;
    setStore(fresh);
    setDocId('order:42');
    setAliceRev(rev1);
    setBobRev(rev1);
    setRaceStage('idle');
    setHttpLog({
      request: 'GET /shop/order:42 HTTP/1.1',
      response: getDocument(fresh, 'order:42'),
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Interactive MVCC Concurrency SVG */}
      <PanelCard
        title="Optimistic Concurrency (MVCC) — Zero Write Locks!"
        subtitle="Watch Alice and Bob edit the same JSON document simultaneously using `_rev` tokens instead of blocking each other."
        badge={
          <StatusPill
            color={
              raceStage === 'bob-conflict'
                ? 'rose'
                : raceStage === 'bob-resolved'
                  ? 'emerald'
                  : 'sky'
            }
          >
            {raceStage === 'bob-conflict'
              ? '409 CONFLICT (STALE _rev REJECTED)'
              : raceStage === 'bob-resolved'
                ? '201 CREATED (RETRY SUCCEEDED)'
                : 'LOCK-FREE MVCC ACTIVE'}
          </StatusPill>
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <ActionButton
            variant="rose"
            icon={<Users className="h-3.5 w-3.5" />}
            onClick={handleSimulateRace}
          >
            1. Simulate Alice & Bob Race (Trigger 409)
          </ActionButton>
          <ActionButton
            variant="emerald"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            disabled={raceStage !== 'bob-conflict'}
            onClick={handleBobRetry}
          >
            2. Bob Refetches Latest & Retries
          </ActionButton>
          <ActionButton
            variant="secondary"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleReset}
          >
            Reset Scene
          </ActionButton>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            viewBox="0 0 860 230"
            className="h-auto w-full"
            role="img"
            aria-label="Alice and Bob MVCC optimistic concurrency diagram"
          >
            {/* Alice Client */}
            <g transform="translate(24, 24)">
              <rect width="205" height="78" rx="14" fill="#0f172a" stroke="#10b981" strokeWidth="1.6" />
              <text x="16" y="26" fill="#6ee7b7" fontSize="13" fontWeight="800">
                Client A: Alice
              </text>
              <text x="16" y="46" fill="#cbd5e1" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                Holds _rev: {aliceRev}
              </text>
              <text x="16" y="64" fill="#94a3b8" fontSize="10">
                {raceStage === 'bob-conflict'
                  ? 'PUT succeeded → 201 Created!'
                  : raceStage === 'bob-resolved'
                    ? 'In sync at latest rev'
                    : 'Reads snapshot freely (0 locks)'}
              </text>
            </g>

            {/* Bob Client */}
            <g transform="translate(24, 128)">
              <rect
                width="205"
                height="78"
                rx="14"
                fill="#0f172a"
                stroke={raceStage === 'bob-conflict' ? '#f43f5e' : '#38bdf8'}
                strokeWidth="1.8"
              />
              <text
                x="16"
                y="26"
                fill={raceStage === 'bob-conflict' ? '#fda4af' : '#7dd3fc'}
                fontSize="13"
                fontWeight="800"
              >
                Client B: Bob
              </text>
              <text x="16" y="46" fill="#cbd5e1" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                Holds _rev: {bobRev}
              </text>
              <text
                x="16"
                y="64"
                fill={raceStage === 'bob-conflict' ? '#fda4af' : '#94a3b8'}
                fontSize="10"
              >
                {raceStage === 'bob-conflict'
                  ? 'PUT rejected → 409 Conflict!'
                  : raceStage === 'bob-resolved'
                    ? 'Fetched latest → 201 Created!'
                    : 'Reads snapshot freely (0 locks)'}
              </text>
            </g>

            {/* Connecting Arrows */}
            <line x1="229" y1="63" x2="540" y2="95" stroke="#10b981" strokeWidth="2" strokeOpacity="0.6" />
            <line
              x1="229"
              y1="167"
              x2="540"
              y2="135"
              stroke={raceStage === 'bob-conflict' ? '#f43f5e' : '#38bdf8'}
              strokeWidth="2.2"
              strokeDasharray={raceStage === 'bob-conflict' ? '6 4' : 'none'}
            />

            {/* Animated Status Badges along wires */}
            {raceStage === 'bob-conflict' && (
              <>
                <motion.g
                  initial={{ x: 255, y: 68 }}
                  animate={{ x: 465, y: 88 }}
                  transition={{ duration: 0.7 }}
                >
                  <rect x="-52" y="-12" width="110" height="22" rx="11" fill="#10b981" />
                  <text x="3" y="3" textAnchor="middle" fill="#020617" fontSize="9.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                    201 → {aliceRev}
                  </text>
                </motion.g>
                <motion.g
                  initial={{ x: 465, y: 142 }}
                  animate={{ x: 270, y: 162 }}
                  transition={{ duration: 0.75, delay: 0.25 }}
                >
                  <rect x="-58" y="-12" width="124" height="22" rx="11" fill="#f43f5e" />
                  <text x="4" y="3" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                    409 STALE _rev!
                  </text>
                </motion.g>
              </>
            )}

            {raceStage === 'bob-resolved' && (
              <motion.g
                initial={{ x: 265, y: 162 }}
                animate={{ x: 465, y: 140 }}
                transition={{ duration: 0.7 }}
              >
                <rect x="-58" y="-12" width="126" height="22" rx="11" fill="#10b981" />
                <text x="5" y="3" textAnchor="middle" fill="#020617" fontSize="9.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                  201 → {bobRev}
                </text>
              </motion.g>
            )}

            {/* CouchDB MVCC Document Store Box */}
            <g transform="translate(542, 22)">
              <rect width="296" height="186" rx="16" fill="#111827" stroke="#f43f5e" strokeWidth="1.8" />
              <text x="16" y="25" fill="#fda4af" fontSize="11" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                COUCHDB DOCUMENT: /shop/order:42
              </text>
              <line x1="16" y1="34" x2="280" y2="34" stroke="#1e293b" />
              <text x="16" y="54" fill="#38bdf8" fontSize="11" fontFamily="JetBrains Mono, monospace">
                _id: &quot;order:42&quot;
              </text>
              <text x="16" y="74" fill="#fbbf24" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                _rev: &quot;{orderWinner?.rev ?? 'deleted'}&quot;
              </text>
              <text x="16" y="96" fill="#e2e8f0" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                status: &quot;{String(orderWinner?.data.status ?? '(tombstone)')}&quot;
              </text>
              <text x="16" y="116" fill="#94a3b8" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
                revisions in history: {orderTree ? Object.keys(orderTree.nodes).length : 0}
              </text>

              {/* Mini Revision Chain inside box */}
              <g transform="translate(16, 136)">
                {orderTree &&
                  Object.values(orderTree.nodes)
                    .sort((a, b) => a.generation - b.generation)
                    .slice(-3)
                    .map((revNode, i) => (
                      <g key={revNode.rev} transform={`translate(${i * 90}, 0)`}>
                        <rect
                          width="82"
                          height="34"
                          rx="8"
                          fill={revNode.rev === orderTree.winningRev ? '#10b98122' : '#1e293b'}
                          stroke={revNode.rev === orderTree.winningRev ? '#10b981' : '#475569'}
                        />
                        <text
                          x="41"
                          y="15"
                          textAnchor="middle"
                          fill={revNode.rev === orderTree.winningRev ? '#6ee7b7' : '#cbd5e1'}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {revNode.rev}
                        </text>
                        <text x="41" y="28" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                          {revNode.deleted ? '_deleted' : revNode.author}
                        </text>
                      </g>
                    ))}
              </g>
            </g>
          </svg>
        </div>
      </PanelCard>

      {/* Bottom Row: Custom JSON Composer + Live HTTP Wire Inspector */}
      <div className="grid gap-5 lg:grid-cols-12">
        <PanelCard
          title="Interactive REST + JSON Document Workbench"
          subtitle="Create, update, read, or tombstone any custom `_id` right here."
          className="lg:col-span-6"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold uppercase text-slate-400">
                Document `_id` (URL Path)
              </label>
              <input
                value={docId}
                onChange={(e) => setDocId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-rose-400 focus:outline-none"
                placeholder="order:42"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase text-slate-400">
                Current `_rev`
              </label>
              <div className="mt-1 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 font-mono text-xs text-amber-300">
                {currentWinner
                  ? currentWinner.deleted
                    ? `${currentWinner.rev} (tombstone)`
                    : currentWinner.rev
                  : '(new document)'}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold uppercase text-slate-400">
                item
              </label>
              <input
                value={itemText}
                onChange={(e) => setItemText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400">
                  status
                </label>
                <input
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold uppercase text-slate-400">
                  qty
                </label>
                <input
                  type="number"
                  min={1}
                  value={qtyNum}
                  onChange={(e) => setQtyNum(Number(e.target.value) || 1)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton variant="primary" icon={<Send className="h-3.5 w-3.5" />} onClick={handleCustomPut}>
              PUT /shop/{docId || '...'}
            </ActionButton>
            <ActionButton variant="sky" icon={<FileJson className="h-3.5 w-3.5" />} onClick={handleCustomGet}>
              GET Document
            </ActionButton>
            <ActionButton variant="amber" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={handleDeleteTombstone}>
              DELETE (Tombstone)
            </ActionButton>
          </div>
        </PanelCard>

        {/* Live HTTP Wire Inspector */}
        <PanelCard
          title="Live HTTP Request & Response Inspector"
          subtitle="CouchDB’s entire API is standard HTTP status codes, ETag headers, and JSON."
          badge={
            <StatusPill color={httpLog.response.ok ? 'emerald' : 'rose'}>
              HTTP {httpLog.response.status} {httpLog.response.statusText}
            </StatusPill>
          }
          className="lg:col-span-6"
        >
          <div className="space-y-3">
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Request →
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-sky-200">
                {httpLog.request}
              </pre>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                {httpLog.response.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <AlertOctagon className="h-3.5 w-3.5 text-rose-400" />
                )}
                <span>
                  ← Response (HTTP {httpLog.response.status} {httpLog.response.statusText})
                </span>
              </div>
              <pre
                className={`overflow-x-auto rounded-xl border p-3 font-mono text-xs ${
                  httpLog.response.ok
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/25 text-rose-200'
                }`}
              >
                {JSON.stringify(httpLog.response.body, null, 2)}
              </pre>
            </div>
          </div>
        </PanelCard>
      </div>
    </div>
  );
}
