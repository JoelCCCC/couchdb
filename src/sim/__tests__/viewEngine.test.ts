import { describe, expect, it } from 'vitest';
import {
  createEmptyViewIndex,
  INITIAL_PRODUCTS,
  queryViewIncremental,
  runMangoFind,
} from '../viewEngine';

describe('viewEngine', () => {
  it('indexes incrementally so editing or adding 1 doc only re-maps that 1 doc', () => {
    const first = queryViewIncremental(createEmptyViewIndex(), INITIAL_PRODUCTS, {
      reduce: true,
      reduceFn: '_sum',
      group: true,
    });
    expect(first.reindexedDocIds).toHaveLength(INITIAL_PRODUCTS.length);
    expect(first.skippedCachedDocIds).toHaveLength(0);

    // Add 1 new doc with seq=7
    const nextDocs = [
      ...INITIAL_PRODUCTS,
      {
        _id: 'prod:107',
        _rev: '1-new001',
        seq: 7,
        name: 'Oolong Reserve',
        category: 'tea',
        price: 30,
        stock: 15,
        active: true,
      },
    ];

    const second = queryViewIncremental(first.indexState, nextDocs, {
      reduce: true,
      reduceFn: '_sum',
      group: true,
    });

    expect(second.reindexedDocIds).toEqual(['prod:107']);
    expect(second.skippedCachedDocIds).toHaveLength(INITIAL_PRODUCTS.length);

    // Tea sum should be 24 + 16 + 30 = 70
    const teaRow = second.rows.find((r) => r.key === 'tea');
    expect(teaRow?.value).toBe(70);
  });

  it('supports startKey/endKey range slicing and ungrouped _count reduction', () => {
    const res = queryViewIncremental(createEmptyViewIndex(), INITIAL_PRODUCTS, {
      startKey: 'coffee',
      endKey: 'coffee',
      reduce: true,
      reduceFn: '_count',
      group: false,
    });
    expect(res.rows).toEqual([{ key: null, value: 2 }]);
  });

  it('evaluates Mango _find JSON selectors accurately', () => {
    const res = runMangoFind(INITIAL_PRODUCTS, {
      category: 'gear',
      minPrice: 30,
      activeOnly: true,
    });
    expect(res.matchedDocs).toHaveLength(1);
    expect(res.matchedDocs[0]._id).toBe('prod:104');
    expect(res.selectorJson).toEqual({
      category: 'gear',
      price: { $gte: 30 },
      active: true,
    });
  });
});
