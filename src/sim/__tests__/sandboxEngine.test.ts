import { describe, expect, it } from 'vitest';
import {
  createSandboxState,
  PROFESSOR_QA_SCENARIOS,
  runProfessorScenario,
  sandboxAddProductAndQueryView,
  sandboxCompact,
  sandboxWriteDoc,
} from '../sandboxEngine';
import { getStorageMetrics } from '../storageEngine';

describe('sandboxEngine', () => {
  it('initializes unified sandbox and supports write, compact, and incremental view query', () => {
    let state = createSandboxState();
    state = sandboxWriteDoc(state, 'order:42', 'Updated order');
    state = sandboxWriteDoc(state, 'order:42', 'Updated order again');
    expect(getStorageMetrics(state.storage).fragmentationPercent).toBeGreaterThan(0);

    state = sandboxCompact(state);
    expect(getStorageMetrics(state.storage).fragmentationPercent).toBe(0);

    state = sandboxAddProductAndQueryView(state);
    expect(state.events[0].category).toBe('VIEW');
  });

  it('runs all 5 Professor Q&A preset scenarios cleanly', () => {
    const base = createSandboxState();
    expect(PROFESSOR_QA_SCENARIOS).toHaveLength(5);

    for (const scenario of PROFESSOR_QA_SCENARIOS) {
      const result = runProfessorScenario(base, scenario.id);
      expect(result.activeScenario).toBe(scenario.id);
      expect(result.events.length).toBeGreaterThan(1);
    }
  });
});
