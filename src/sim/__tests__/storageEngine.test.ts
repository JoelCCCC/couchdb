import { describe, expect, it } from 'vitest';
import {
  appendWrite,
  compactDatabase,
  createStorageState,
  getStorageMetrics,
  simulatePowerCrashAndRecover,
  traceRead,
} from '../storageEngine';

describe('storageEngine', () => {
  it('appends writes strictly at EOF without mutating previous blocks and traces reads from latest header', () => {
    let state = createStorageState();
    state = appendWrite(state, 'doc:a', '1-aaa111', 'First write', 1024);
    const blocksAfterFirst = state.blocks.length;
    const firstHeaderId = state.liveHeaderBlockId;

    state = appendWrite(state, 'doc:a', '2-bbb222', 'Second write', 1024);
    expect(state.blocks.length).toBeGreaterThan(blocksAfterFirst);
    expect(state.liveHeaderBlockId).not.toBe(firstHeaderId);

    // Prior blocks remain in file, now marked historical (live: false)
    const oldHeader = state.blocks.find((b) => b.blockId === firstHeaderId);
    expect(oldHeader).toBeDefined();
    expect(oldHeader?.live).toBe(false);

    // Read path traverses Header -> Root -> Branch -> Leaf
    const trace = traceRead(state, 'doc:a');
    expect(trace.found).toBe(true);
    expect(trace.rev).toBe('2-bbb222');
    expect(trace.hops).toBe(4);
    expect(trace.visitedBlockIds[0]).toBe(state.liveHeaderBlockId);
  });

  it('recovers cleanly from a mid-write power crash by scanning backward to the last valid header', () => {
    let state = createStorageState();
    state = appendWrite(state, 'order:1', '1-111111', 'Committed order');
    const safeHeaderId = state.liveHeaderBlockId;

    const recovered = simulatePowerCrashAndRecover(state, 'order:corrupted');
    expect(recovered.liveHeaderBlockId).toBe(safeHeaderId);
    expect(recovered.lastCrashRecovery?.discardedBlocks).toHaveLength(1);
    expect(recovered.lastCrashRecovery?.recoveredHeaderId).toBe(safeHeaderId);

    // Committed doc is still intact and readable
    const read = traceRead(recovered, 'order:1');
    expect(read.found).toBe(true);
    expect(read.rev).toBe('1-111111');
  });

  it('reclaims historical disk space during compaction while keeping all live documents readable', () => {
    let state = createStorageState();
    state = appendWrite(state, 'order:1', '1-a1', 'v1');
    state = appendWrite(state, 'order:1', '2-a2', 'v2');
    state = appendWrite(state, 'order:1', '3-a3', 'v3');
    state = appendWrite(state, 'order:2', '1-b1', 'v1');

    const beforeMetrics = getStorageMetrics(state);
    expect(beforeMetrics.fragmentationPercent).toBeGreaterThan(40);

    const { state: compacted, stats } = compactDatabase(state);
    expect(stats.bytesAfter).toBeLessThan(stats.bytesBefore);
    expect(stats.reclaimedPercent).toBeGreaterThan(40);
    expect(stats.blocksRemoved).toBeGreaterThan(0);

    const afterMetrics = getStorageMetrics(compacted);
    expect(afterMetrics.fragmentationPercent).toBe(0);
    expect(traceRead(compacted, 'order:1').rev).toBe('3-a3');
    expect(traceRead(compacted, 'order:2').rev).toBe('1-b1');
  });
});
