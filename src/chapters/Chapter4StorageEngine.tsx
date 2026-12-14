import { motion } from 'framer-motion';
import {
  Database,
  Flame,
  HardDrive,
  PlusCircle,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { ActionButton, MetricTile, PanelCard, StatusPill } from '../components/ui/Primitives';
import {
  appendWrite,
  compactDatabase,
  createStorageState,
  fnv1aHex,
  getStorageMetrics,
  type ReadTrace,
  simulatePowerCrashAndRecover,
  type StorageBlock,
  type StorageState,
  traceRead,
} from '../sim';

function createInitialStorage(): StorageState {
  let s = createStorageState();
  s = appendWrite(s, 'user:alice', '1-a41c20', 'Alice profile v1', 1024);
  s = appendWrite(s, 'order:42', '1-8b92f1', 'Order #42 v1', 1024);
  return s;
}

const BLOCK_STYLES: Record<
  StorageBlock['kind'],
  { fillLive: string; strokeLive: string; text: string; short: string }
> = {
  leaf: { fillLive: '#0ea5e922', strokeLive: '#38bdf8', text: '#7dd3fc', short: 'LEAF' },
  branch: { fillLive: '#a855f722', strokeLive: '#a855f7', text: '#d8b4fe', short: 'B-TREE' },
  root: { fillLive: '#f59e0b22', strokeLive: '#f59e0b', text: '#fcd34d', short: 'ROOT' },
  header: { fillLive: '#10b98128', strokeLive: '#10b981', text: '#6ee7b7', short: 'HEADER' },
  corrupt: { fillLive: '#f43f5e33', strokeLive: '#f43f5e', text: '#fda4af', short: 'CORRUPT' },
};

export function Chapter4StorageEngine() {
  const [storage, setStorage] = useState<StorageState>(() => createInitialStorage());
  const [selectedDoc, setSelectedDoc] = useState<string>('order:42');
  const [readTrace, setReadTrace] = useState<ReadTrace | null>(null);
  const [statusBanner, setStatusBanner] = useState(
    'Every write appends new Leaf + Copy-on-Write B-Tree + Footer Header strictly at EOF. Old blocks are never overwritten!',
  );

  const metrics = getStorageMetrics(storage);
  const docIds = Object.keys(storage.docs).sort();

  const handleAppendUpdate = (targetId?: string) => {
    const id = targetId ?? selectedDoc;
    const prevRev = storage.docs[id]?.rev;
    const nextGen = prevRev ? (Number.parseInt(prevRev.split('-')[0], 10) || 1) + 1 : 1;
    const rev = `${nextGen}-${fnv1aHex(`${id}|${nextGen}|${storage.commitCount}`, 6)}`;
    const next = appendWrite(storage, id, rev, `${id} revision ${nextGen}`, 1024);
    setStorage(next);
    setReadTrace(null);
    setStatusBanner(
      `Appended ${id} (${rev}) + Copy-on-Write B-Tree + Header #${next.commitCount} at EOF. Prior Header & Branch turned dim amber (still safe for active readers!).`,
    );
  };

  const handleAddNewDoc = () => {
    const nextNum = Object.keys(storage.docs).length + 1;
    const id = `doc:item-${nextNum}`;
    setSelectedDoc(id);
    handleAppendUpdate(id);
  };

  const handleTraceRead = () => {
    const trace = traceRead(storage, selectedDoc);
    setReadTrace(trace);
    if (trace.found) {
      setStatusBanner(
        `Lock-free GET "${selectedDoc}" walked ${trace.hops} hops: Footer Header → Root → Branch → Leaf (rev ${trace.rev}).`,
      );
    }
  };

  const handlePowerCrash = () => {
    const crashed = simulatePowerCrashAndRecover(storage, 'order:interrupted');
    setStorage(crashed);
    setReadTrace(null);
    setStatusBanner(
      `POWER LOSS MID-WRITE! Corrupted partial tail block appended with NO checksummed Header. On restart, CouchDB scanned backward 1 block to intact Header #${crashed.commitCount} — 0 data loss, 0 fsck!`,
    );
  };

  const handleCompact = () => {
    const { state: compacted, stats } = compactDatabase(storage);
    setStorage(compacted);
    setReadTrace(null);
    setStatusBanner(
      `Compaction complete! Copied only reachable live blocks into a fresh .couch file and atomically swapped: removed ${stats.blocksRemoved} historical/corrupt blocks (reclaimed ${stats.reclaimedPercent}% disk!).`,
    );
  };

  const handleReset = () => {
    setStorage(createInitialStorage());
    setSelectedDoc('order:42');
    setReadTrace(null);
    setStatusBanner('Reset `.couch` file to clean initial state.');
  };

  // Layout coordinates for sequential file visualization (scrollable if wide)
  const blockW = 72;
  const blockGap = 8;
  const startX = 22;
  const svgWidth = Math.max(840, startX * 2 + storage.blocks.length * (blockW + blockGap));

  const blockXMap = new Map<number, number>();
  storage.blocks.forEach((blk, idx) => {
    blockXMap.set(blk.blockId, startX + idx * (blockW + blockGap));
  });

  const visitedSet = new Set(readTrace?.visitedBlockIds ?? []);

  return (
    <div className="space-y-5">
      {/* Main Storage Controls + Metrics */}
      <PanelCard
        title="Inside a `.couch` File: Append-Only Copy-on-Write B-Tree"
        subtitle="Notice how new blocks always append strictly to the right (EOF). Live blocks glow; superseded blocks turn dim amber until Compaction runs."
        badge={
          <StatusPill
            color={
              storage.lastCrashRecovery
                ? 'rose'
                : metrics.fragmentationPercent > 45
                  ? 'amber'
                  : 'emerald'
            }
          >
            {storage.lastCrashRecovery
              ? 'RECOVERED FROM CRASH (0 DATA LOSS)'
              : `${metrics.fragmentationPercent}% HISTORICAL BLOAT`}
          </StatusPill>
        }
      >
        {/* Interactive Controls */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select
            value={selectedDoc}
            onChange={(e) => setSelectedDoc(e.target.value)}
            aria-label="Select document to update or read"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-rose-400 focus:outline-none"
          >
            {docIds.map((id) => (
              <option key={id} value={id}>
                {id} ({storage.docs[id].rev})
              </option>
            ))}
          </select>

          <ActionButton
            variant="primary"
            icon={<Database className="h-3.5 w-3.5" />}
            onClick={() => handleAppendUpdate()}
          >
            Update Selected Doc
          </ActionButton>

          <ActionButton
            variant="sky"
            icon={<PlusCircle className="h-3.5 w-3.5" />}
            onClick={handleAddNewDoc}
          >
            + Write New Doc
          </ActionButton>

          <ActionButton
            variant="violet"
            icon={<Search className="h-3.5 w-3.5" />}
            onClick={handleTraceRead}
          >
            Trace Read Path (GET)
          </ActionButton>

          <ActionButton
            variant="rose"
            icon={<Flame className="h-3.5 w-3.5" />}
            onClick={handlePowerCrash}
          >
            Simulate Power Crash!
          </ActionButton>

          <ActionButton
            variant="emerald"
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={handleCompact}
          >
            Run Compaction
          </ActionButton>

          <ActionButton
            variant="secondary"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleReset}
          >
            Reset
          </ActionButton>
        </div>

        {/* Sequential Disk File + B-Tree Pointer Arcs SVG */}
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/90 p-3">
          <svg
            width={svgWidth}
            height="245"
            viewBox={`0 0 ${svgWidth} 245`}
            className="block"
            role="img"
            aria-label="Append-only B-Tree .couch file disk layout"
          >
            {/* Axis Labels */}
            <text x="22" y="18" fill="#64748b" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              BYTE 0 (OLDEST BLOCKS — NEVER OVERWRITTEN)
            </text>
            <text
              x={svgWidth - 22}
              y="18"
              textAnchor="end"
              fill="#6ee7b7"
              fontSize="10"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              EOF ({(metrics.totalBytes / 1024).toFixed(1)} KB) → APPEND HERE
            </text>

            {/* Pointer Arcs for Live B-Tree (Header -> Root -> Branch -> Leaf) */}
            {storage.blocks
              .filter((b) => b.live && b.childBlockIds.length > 0)
              .map((parent) => {
                const px = (blockXMap.get(parent.blockId) ?? 0) + blockW / 2;
                return parent.childBlockIds.map((childId) => {
                  const cx = (blockXMap.get(childId) ?? 0) + blockW / 2;
                  const isReadPath =
                    visitedSet.has(parent.blockId) && visitedSet.has(childId);
                  const midX = (px + cx) / 2;
                  const arcHeight = Math.min(88, 28 + Math.abs(px - cx) * 0.14);
                  const controlY = 122 - arcHeight;
                  return (
                    <motion.path
                      key={`${parent.blockId}->${childId}`}
                      d={`M ${px} 122 Q ${midX} ${controlY} ${cx} 122`}
                      fill="none"
                      stroke={isReadPath ? '#f43f5e' : '#38bdf8'}
                      strokeWidth={isReadPath ? 3 : 1.5}
                      strokeOpacity={isReadPath ? 1 : 0.45}
                      strokeDasharray={isReadPath ? 'none' : '4 3'}
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.45 }}
                    />
                  );
                });
              })}

            {/* Backward scan arrow on crash recovery */}
            {storage.lastCrashRecovery &&
              storage.lastCrashRecovery.recoveredHeaderId !== null && (
                <g>
                  {(() => {
                    const lastBlock = storage.blocks[storage.blocks.length - 1];
                    const badX = (blockXMap.get(lastBlock.blockId) ?? 0) + blockW / 2;
                    const goodX =
                      (blockXMap.get(storage.lastCrashRecovery.recoveredHeaderId) ?? 0) +
                      blockW / 2;
                    return (
                      <>
                        <path
                          d={`M ${badX} 204 Q ${(badX + goodX) / 2} 234 ${goodX} 204`}
                          fill="none"
                          stroke="#fb7185"
                          strokeWidth="2.5"
                          strokeDasharray="5 3"
                        />
                        <text
                          x={(badX + goodX) / 2}
                          y="238"
                          textAnchor="middle"
                          fill="#fda4af"
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          ← Backward Scan Ignores Corrupt Tail
                        </text>
                      </>
                    );
                  })()}
                </g>
              )}

            {/* Sequential Disk Blocks */}
            {storage.blocks.map((blk) => {
              const x = blockXMap.get(blk.blockId) ?? 0;
              const style = BLOCK_STYLES[blk.kind];
              const isHighlighted = visitedSet.has(blk.blockId);
              const isLive = blk.live && blk.valid;

              return (
                <motion.g
                  key={blk.blockId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  transform={`translate(${x}, 122)`}
                >
                  <rect
                    width={blockW}
                    height="78"
                    rx="10"
                    fill={
                      !blk.valid
                        ? '#f43f5e33'
                        : isHighlighted
                          ? '#f43f5e30'
                          : isLive
                            ? style.fillLive
                            : '#1e293b66'
                    }
                    stroke={
                      !blk.valid
                        ? '#f43f5e'
                        : isHighlighted
                          ? '#f43f5e'
                          : isLive
                            ? style.strokeLive
                            : '#78350f'
                    }
                    strokeWidth={isHighlighted || !blk.valid ? 2.4 : isLive ? 1.6 : 1}
                    strokeDasharray={!blk.valid ? '4 2' : isLive ? 'none' : '3 3'}
                  />

                  <text
                    x={blockW / 2}
                    y="19"
                    textAnchor="middle"
                    fill={!blk.valid ? '#fda4af' : isLive ? style.text : '#92400e'}
                    fontSize="9.5"
                    fontWeight="800"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {style.short}
                  </text>

                  <text
                    x={blockW / 2}
                    y="35"
                    textAnchor="middle"
                    fill={isLive ? '#f8fafc' : '#64748b'}
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    #{blk.blockId}
                  </text>

                  <text
                    x={blockW / 2}
                    y="51"
                    textAnchor="middle"
                    fill={isLive ? '#cbd5e1' : '#64748b'}
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {blk.docId ? blk.docId.slice(0, 9) : `v${blk.generation}`}
                  </text>

                  <text
                    x={blockW / 2}
                    y="68"
                    textAnchor="middle"
                    fill={!blk.valid ? '#fb7185' : isLive ? '#10b981' : '#b45309'}
                    fontSize="8"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {!blk.valid ? 'IGNORED' : isLive ? 'LIVE' : 'DEAD'}
                  </text>
                </motion.g>
              );
            })}
          </svg>
        </div>

        {/* Live Narrator Strip */}
        <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-xs text-slate-200">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusBanner}</span>
        </div>
      </PanelCard>

      {/* Metrics + Legend */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Total File Size"
          value={`${(metrics.totalBytes / 1024).toFixed(1)} KB`}
          hint={`${storage.blocks.length} sequential disk blocks`}
          accent="text-sky-300"
        />
        <MetricTile
          label="Live Reachable Data"
          value={`${(metrics.liveBytes / 1024).toFixed(1)} KB`}
          hint={`${metrics.liveBlockCount} live B-Tree blocks`}
          accent="text-emerald-300"
        />
        <MetricTile
          label="Historical / Reclaimable"
          value={`${metrics.fragmentationPercent}%`}
          hint={`${metrics.deadBlockCount} old/dead blocks (${(metrics.deadBytes / 1024).toFixed(1)} KB)`}
          accent={metrics.fragmentationPercent > 40 ? 'text-amber-300' : 'text-slate-200'}
        />
        <MetricTile
          label="Compactions Run"
          value={storage.compactionCount}
          hint="Atomic `.couch` file swaps"
          accent="text-violet-300"
        />
      </div>
    </div>
  );
}
