import { describe, expect, it } from 'vitest';
import {
  createMvccStore,
  deleteDocument,
  getDocument,
  insertReplicatedRevision,
  putDocument,
  resolveDocumentConflict,
} from '../mvccEngine';

describe('mvccEngine', () => {
  it('creates a document with rev 1-<hash> and retrieves it', () => {
    const initial = createMvccStore();
    const put = putDocument(initial, 'order:42', { item: 'Laptop', qty: 1 }, { author: 'alice' });

    expect(put.result.status).toBe(201);
    expect(put.result.ok).toBe(true);
    expect(String(put.result.body.rev)).toMatch(/^1-[0-9a-f]{6}$/);

    const got = getDocument(put.store, 'order:42');
    expect(got.status).toBe(200);
    expect(got.body._id).toBe('order:42');
    expect(got.body.item).toBe('Laptop');
    expect(got.body._rev).toBe(put.result.body.rev);
  });

  it('rejects stale or missing _rev updates with HTTP 409 Conflict (optimistic locking)', () => {
    let store = createMvccStore();
    const v1 = putDocument(store, 'order:42', { status: 'draft' }, { author: 'alice' });
    store = v1.store;
    const rev1 = String(v1.result.body.rev);

    // Alice updates cleanly with rev1 -> rev2
    const v2 = putDocument(store, 'order:42', { status: 'paid' }, { expectedRev: rev1, author: 'alice' });
    expect(v2.result.status).toBe(201);
    store = v2.store;

    // Bob submits stale rev1 -> must get 409 Conflict without modifying store
    const stale = putDocument(store, 'order:42', { status: 'cancelled' }, { expectedRev: rev1, author: 'bob' });
    expect(stale.result.status).toBe(409);
    expect(stale.result.ok).toBe(false);
    expect(getDocument(stale.store, 'order:42').body.status).toBe('paid');
  });

  it('tombstones deleted documents so GET returns 404 deleted', () => {
    const v1 = putDocument(createMvccStore(), 'note:1', { text: 'temp' });
    const rev1 = String(v1.result.body.rev);

    const del = deleteDocument(v1.store, 'note:1', rev1);
    expect(del.result.status).toBe(200);
    expect(del.result.body._deleted).toBe(true);

    const got = getDocument(del.store, 'note:1');
    expect(got.status).toBe(404);
    expect(got.body.reason).toBe('deleted');
  });

  it('picks a deterministic winning revision across replicated sibling branches and resolves conflicts cleanly', () => {
    const base = putDocument(createMvccStore(), 'patient:104', { dosage: 50 }, { author: 'seed' });
    const rev1 = String(base.result.body.rev);

    // Simulate two independent nodes writing gen-2 revisions off rev1
    const branchA = {
      rev: '2-aaaaaa',
      generation: 2,
      parentRev: rev1,
      data: { dosage: 60 },
      deleted: false,
      author: 'cloud',
      timestamp: 2,
    };
    const branchB = {
      rev: '2-ffffff',
      generation: 2,
      parentRev: rev1,
      data: { dosage: 75 },
      deleted: false,
      author: 'tablet',
      timestamp: 2,
    };

    // Order 1: A then B
    const s1 = insertReplicatedRevision(
      insertReplicatedRevision(base.store, 'patient:104', branchA).store,
      'patient:104',
      branchB,
    ).store;

    // Order 2: B then A
    const s2 = insertReplicatedRevision(
      insertReplicatedRevision(base.store, 'patient:104', branchB).store,
      'patient:104',
      branchA,
    ).store;

    // Both nodes MUST agree on the exact same winner regardless of insertion order
    expect(s1.docs['patient:104'].winningRev).toBe('2-ffffff');
    expect(s2.docs['patient:104'].winningRev).toBe('2-ffffff');
    expect(s1.docs['patient:104'].conflictRevs).toEqual(['2-aaaaaa']);

    // Resolve conflict by merging onto winner and tombstoning loser
    const resolved = resolveDocumentConflict(s1, 'patient:104', '2-ffffff', { dosage: 65 });
    expect(resolved.tombstonedRevs).toHaveLength(1);
    expect(resolved.store.docs['patient:104'].conflictRevs).toHaveLength(0);
    expect(getDocument(resolved.store, 'patient:104').body.dosage).toBe(65);
  });
});
