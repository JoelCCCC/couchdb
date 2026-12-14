import { motion } from 'framer-motion';
import {
  Filter,
  Layers,
  Play,
  PlusCircle,
  RotateCcw,
  Search,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, MetricTile, PanelCard, StatusPill } from '../components/ui/Primitives';
import {
  createEmptyViewIndex,
  fnv1aHex,
  INITIAL_PRODUCTS,
  type ProductDoc,
  queryViewIncremental,
  runMangoFind,
  type ViewIndexState,
  type ViewQueryResult,
} from '../sim';

export function Chapter7ViewsMango() {
  const [tab, setTab] = useState<'mapreduce' | 'mango'>('mapreduce');
  const [docs, setDocs] = useState<ProductDoc[]>(() => [...INITIAL_PRODUCTS]);
  const [viewIndex, setViewIndex] = useState<ViewIndexState>(() => createEmptyViewIndex());
  const [lastResult, setLastResult] = useState<ViewQueryResult | null>(null);

  // MapReduce Query Options
  const [reduceEnabled, setReduceEnabled] = useState(true);
  const [reduceFn, setReduceFn] = useState<'_sum' | '_count' | '_stats'>('_sum');
  const [group, setGroup] = useState(true);
  const [rangeFilter, setRangeFilter] = useState<'all' | 'coffee' | 'gear' | 'tea'>('all');

  // Mango _find Controls
  const [mangoCat, setMangoCat] = useState<string>('all');
  const [mangoMinPrice, setMangoMinPrice] = useState<number>(15);
  const [mangoActiveOnly, setMangoActiveOnly] = useState<boolean>(true);

  const runView = (
    overrideDocs?: ProductDoc[],
    overrideOpts?: {
      reduce?: boolean;
      reduceFn?: '_sum' | '_count' | '_stats';
      group?: boolean;
      rangeFilter?: 'all' | 'coffee' | 'gear' | 'tea';
    },
  ) => {
    const targetDocs = overrideDocs ?? docs;
    const rf = overrideOpts?.rangeFilter ?? rangeFilter;
    const res = queryViewIncremental(viewIndex, targetDocs, {
      startKey: rf === 'all' ? undefined : rf,
      endKey: rf === 'all' ? undefined : rf,
      reduce: overrideOpts?.reduce ?? reduceEnabled,
      reduceFn: overrideOpts?.reduceFn ?? reduceFn,
      group: overrideOpts?.group ?? group,
    });
    setViewIndex(res.indexState);
    setLastResult(res);
  };

  const handleAddProduct = () => {
    const nextSeq = docs.reduce((m, d) => Math.max(m, d.seq), 0) + 1;
    const categories = ['coffee', 'tea', 'gear'];
    const cat = categories[nextSeq % categories.length];
    const newId = `prod:${100 + nextSeq}`;
    const newDoc: ProductDoc = {
      _id: newId,
      _rev: `1-${fnv1aHex(newId, 6)}`,
      seq: nextSeq,
      name:
        cat === 'coffee'
          ? `Roast Lot #${nextSeq}`
          : cat === 'tea'
            ? `Oolong #${nextSeq}`
            : `Scale #${nextSeq}`,
      category: cat,
      price: 20 + (nextSeq % 4) * 5,
      stock: 25,
      active: true,
    };
    setDocs((prev) => [...prev, newDoc]);
  };

  const handleEditFirstDoc = () => {
    const nextSeq = docs.reduce((m, d) => Math.max(m, d.seq), 0) + 1;
    setDocs((prev) =>
      prev.map((d, idx) =>
        idx === 0
          ? {
              ...d,
              seq: nextSeq,
              price: d.price + 4,
              _rev: `${(Number.parseInt(d._rev.split('-')[0], 10) || 1) + 1}-${fnv1aHex(String(nextSeq), 6)}`,
            }
          : d,
      ),
    );
  };

  const handleReset = () => {
    setDocs([...INITIAL_PRODUCTS]);
    setViewIndex(createEmptyViewIndex());
    setLastResult(null);
    setRangeFilter('all');
  };

  const pendingDirtyCount = docs.filter((d) => d.seq > viewIndex.lastIndexedSeq).length;
  const reindexedSet = new Set(lastResult?.reindexedDocIds ?? []);
  const mangoResult = runMangoFind(docs, {
    category: mangoCat,
    minPrice: mangoMinPrice,
    activeOnly: mangoActiveOnly,
  });

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => setTab('mapreduce')}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'mapreduce'
                ? 'bg-violet-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Incremental MapReduce View
          </button>
          <button
            type="button"
            onClick={() => setTab('mango')}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-xs font-bold transition ${
              tab === 'mango'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Mango Declarative Query (`_find`)
          </button>
        </div>

        <StatusPill color={pendingDirtyCount > 0 ? 'amber' : 'emerald'}>
          {pendingDirtyCount > 0
            ? `${pendingDirtyCount} UNINDEXED DELTA DOC(S) (seq > ${viewIndex.lastIndexedSeq})`
            : `VIEW INDEX UP TO DATE (lastSeq = ${viewIndex.lastIndexedSeq})`}
        </StatusPill>
      </div>

      {tab === 'mapreduce' ? (
        <>
          <PanelCard
            title="Incremental MapReduce Pipeline (Docs → Map → Sorted View B-Tree → Reduce)"
            subtitle="Run a query once, then add or edit 1 document and query again: CouchDB skips all cached docs and maps ONLY the single dirty document!"
          >
            {/* Interactive Controls */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <ActionButton
                variant="primary"
                icon={<Play className="h-3.5 w-3.5" />}
                onClick={() => runView()}
              >
                Run Incremental View Query
              </ActionButton>
              <ActionButton
                variant="sky"
                icon={<PlusCircle className="h-3.5 w-3.5" />}
                onClick={handleAddProduct}
              >
                + Add 1 New Product
              </ActionButton>
              <ActionButton
                variant="amber"
                icon={<Zap className="h-3.5 w-3.5" />}
                onClick={handleEditFirstDoc}
              >
                Edit prod:101 (+$4)
              </ActionButton>
              <ActionButton
                variant="secondary"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleReset}
              >
                Reset
              </ActionButton>
            </div>

            {/* Animated Pipeline SVG */}
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
              <svg
                viewBox="0 0 860 270"
                className="h-auto w-full"
                role="img"
                aria-label="Incremental MapReduce pipeline diagram"
              >
                {/* Stage 1: Raw Docs */}
                <text x="115" y="20" textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  1. DOCUMENTS (_changes)
                </text>
                {docs.slice(0, 7).map((doc, idx) => {
                  const y = 32 + idx * 32;
                  const isDirty = doc.seq > viewIndex.lastIndexedSeq;
                  const justMapped = reindexedSet.has(doc._id);
                  return (
                    <g key={doc._id} transform={`translate(14, ${y})`}>
                      <rect
                        width="202"
                        height="26"
                        rx="7"
                        fill={
                          isDirty
                            ? '#f59e0b22'
                            : justMapped
                              ? '#a855f72b'
                              : '#0f172a'
                        }
                        stroke={
                          isDirty
                            ? '#f59e0b'
                            : justMapped
                              ? '#a855f7'
                              : '#10b98166'
                        }
                        strokeWidth={isDirty || justMapped ? 1.8 : 1.1}
                      />
                      <text x="10" y="17" fill="#f8fafc" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                        {doc._id}
                      </text>
                      <text x="78" y="17" fill="#94a3b8" fontSize="9" fontFamily="JetBrains Mono, monospace">
                        {doc.category} ${doc.price}
                      </text>
                      <text
                        x="194"
                        y="17"
                        textAnchor="end"
                        fill={isDirty ? '#fcd34d' : justMapped ? '#d8b4fe' : '#6ee7b7'}
                        fontSize="8.5"
                        fontWeight="800"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {isDirty ? `NEW s${doc.seq}` : justMapped ? 'MAPPED!' : 'CACHED'}
                      </text>
                    </g>
                  );
                })}

                {/* Arrow 1 -> 2 */}
                <line x1="220" y1="138" x2="256" y2="138" stroke="#a855f7" strokeWidth="2.2" />

                {/* Stage 2: Map Function Box */}
                <g transform="translate(260, 48)">
                  <rect width="175" height="175" rx="14" fill="#1e1033" stroke="#a855f7" strokeWidth="1.8" />
                  <text x="87" y="24" textAnchor="middle" fill="#d8b4fe" fontSize="11" fontWeight="800" fontFamily="JetBrains Mono, monospace">
                    2. map(doc)
                  </text>
                  <line x1="14" y1="34" x2="161" y2="34" stroke="#581c87" />
                  <text x="14" y="56" fill="#e9d5ff" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    if (doc.active) &#123;
                  </text>
                  <text x="22" y="74" fill="#38bdf8" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    emit(doc.category,
                  </text>
                  <text x="38" y="90" fill="#38bdf8" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    doc.price);
                  </text>
                  <text x="14" y="108" fill="#e9d5ff" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    &#125;
                  </text>
                  <rect x="14" y="124" width="147" height="36" rx="8" fill="#0f172a" stroke="#7e22ce" />
                  <text x="87" y="140" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="JetBrains Mono, monospace">
                    lastSeq = {viewIndex.lastIndexedSeq}
                  </text>
                  <text x="87" y="154" textAnchor="middle" fill="#6ee7b7" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    Total map() calls: {viewIndex.totalMapCalls}
                  </text>
                </g>

                {/* Arrow 2 -> 3 */}
                <line x1="438" y1="138" x2="472" y2="138" stroke="#38bdf8" strokeWidth="2.2" />

                {/* Stage 3: Sorted View B-Tree */}
                <text x="568" y="20" textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  3. SORTED VIEW B-TREE
                </text>
                <rect x="476" y="30" width="184" height="222" rx="14" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
                {viewIndex.rows.length === 0 ? (
                  <text x="568" y="142" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    Click Run Query to build
                  </text>
                ) : (
                  viewIndex.rows.slice(0, 7).map((row, idx) => {
                    const y = 42 + idx * 29;
                    const inSlice = rangeFilter === 'all' || row.key === rangeFilter;
                    return (
                      <motion.g
                        key={`${row.docId}-${row.sourceSeq}`}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transform={`translate(486, ${y})`}
                      >
                        <rect
                          width="164"
                          height="23"
                          rx="6"
                          fill={inSlice ? '#0ea5e925' : '#1e293b55'}
                          stroke={inSlice ? '#38bdf8' : '#334155'}
                        />
                        <text
                          x="8"
                          y="15"
                          fill={inSlice ? '#7dd3fc' : '#64748b'}
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          &quot;{row.key}&quot; → ${row.value}
                        </text>
                        <text
                          x="156"
                          y="15"
                          textAnchor="end"
                          fill="#94a3b8"
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {row.docId}
                        </text>
                      </motion.g>
                    );
                  })
                )}

                {/* Arrow 3 -> 4 */}
                <line x1="664" y1="138" x2="694" y2="138" stroke="#10b981" strokeWidth="2.2" />

                {/* Stage 4: Reduce Output */}
                <text x="772" y="20" textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  4. RESULT ({reduceEnabled ? reduceFn : 'RAW'})
                </text>
                <rect x="698" y="30" width="150" height="222" rx="14" fill="#062018" stroke="#10b981" strokeWidth="1.6" />
                {!lastResult ? (
                  <text x="773" y="142" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    Awaiting query…
                  </text>
                ) : (
                  lastResult.rows.slice(0, 6).map((r, idx) => {
                    const valText =
                      typeof r.value === 'number'
                        ? reduceFn === '_sum'
                          ? `$${r.value}`
                          : String(r.value)
                        : `sum:$${r.value.sum} (n=${r.value.count})`;
                    return (
                      <g key={`${r.key ?? 'all'}-${idx}`} transform={`translate(708, ${44 + idx * 32})`}>
                        <rect width="130" height="26" rx="7" fill="#10b98122" stroke="#10b981" strokeOpacity="0.6" />
                        <text x="8" y="16" fill="#6ee7b7" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                          {r.key ?? 'ALL'}: {valText}
                        </text>
                      </g>
                    );
                  })
                )}
              </svg>
            </div>
          </PanelCard>

          {/* Query Options & Incremental Performance Metrics */}
          <div className="grid gap-5 lg:grid-cols-12">
            <PanelCard
              title="Query Options (Range Slice + Built-In Erlang Reducers)"
              className="lg:col-span-7"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-400">
                    startkey / endkey
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', 'coffee', 'gear', 'tea'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setRangeFilter(cat);
                          runView(docs, { rangeFilter: cat });
                        }}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition ${
                          rangeFilter === cat
                            ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-400">
                    Built-In Reducer
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['_sum', '_count', '_stats'] as const).map((fn) => (
                      <button
                        key={fn}
                        type="button"
                        onClick={() => {
                          setReduceFn(fn);
                          setReduceEnabled(true);
                          runView(docs, { reduce: true, reduceFn: fn });
                        }}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition ${
                          reduceEnabled && reduceFn === fn
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        {fn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold uppercase text-slate-400">
                    Grouping & Mode
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !group;
                        setGroup(next);
                        runView(docs, { group: next });
                      }}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                        group
                          ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      group={String(group)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !reduceEnabled;
                        setReduceEnabled(next);
                        runView(docs, { reduce: next });
                      }}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                        reduceEnabled
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      reduce={String(reduceEnabled)}
                    </button>
                  </div>
                </div>
              </div>
            </PanelCard>

            <PanelCard title="Last Query Efficiency" className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-2.5">
                <MetricTile
                  label="Docs Mapped"
                  value={lastResult ? lastResult.reindexedDocIds.length : 0}
                  hint="Only delta seq > lastSeq"
                  accent="text-violet-300"
                />
                <MetricTile
                  label="Cached (Skipped)"
                  value={lastResult ? lastResult.skippedCachedDocIds.length : 0}
                  hint="Zero re-computation!"
                  accent="text-emerald-300"
                />
              </div>
            </PanelCard>
          </div>
        </>
      ) : (
        /* Mango Declarative Query Tab */
        <div className="grid gap-5 lg:grid-cols-12">
          <PanelCard
            title="Mango Declarative Query Builder (`POST /catalog/_find`)"
            subtitle="Prefer JSON selectors over writing JavaScript MapReduce? CouchDB Mango lets you filter documents declaratively."
            className="lg:col-span-6"
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-400">
                    category
                  </label>
                  <select
                    value={mangoCat}
                    onChange={(e) => setMangoCat(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  >
                    <option value="all">(any category)</option>
                    <option value="coffee">coffee</option>
                    <option value="tea">tea</option>
                    <option value="gear">gear</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-400">
                    min price ($gte): ${mangoMinPrice}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={mangoMinPrice}
                    onChange={(e) => setMangoMinPrice(Number(e.target.value))}
                    className="mt-3 w-full accent-sky-500"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={mangoActiveOnly}
                  onChange={(e) => setMangoActiveOnly(e.target.checked)}
                  className="accent-sky-500"
                />
                <span>Only match `active: true` products</span>
              </label>

              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  <Filter className="h-3.5 w-3.5" />
                  <span>Generated Mango `_find` JSON Payload</span>
                </div>
                <pre className="rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-sky-200">
                  {JSON.stringify({ selector: mangoResult.selectorJson }, null, 2)}
                </pre>
              </div>
            </div>
          </PanelCard>

          <PanelCard
            title="Matched Documents"
            subtitle={`Matched ${mangoResult.matchedDocs.length} of ${mangoResult.docsExamined} documents`}
            badge={
              <StatusPill color="emerald">
                <Search className="h-3 w-3" /> {mangoResult.matchedDocs.length} HITS
              </StatusPill>
            }
            className="lg:col-span-6"
          >
            <div className="space-y-2">
              {mangoResult.matchedDocs.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 text-center text-xs text-slate-400">
                  No documents match this Mango selector. Try lowering the minimum price!
                </div>
              ) : (
                mangoResult.matchedDocs.map((doc) => (
                  <div
                    key={doc._id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-sky-400" />
                        <span className="font-bold text-slate-100">{doc.name}</span>
                        <span className="font-mono text-[10px] text-slate-400">{doc._id}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        category: &quot;{doc.category}&quot; · stock: {doc.stock} · active: {String(doc.active)}
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
                      ${doc.price}
                    </span>
                  </div>
                ))
              )}
            </div>
          </PanelCard>
        </div>
      )}
    </div>
  );
}
