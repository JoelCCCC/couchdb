import type {
  EmittedViewRow,
  MangoResult,
  MangoSelector,
  ProductDoc,
  ViewIndexState,
  ViewQueryOptions,
  ViewQueryResult,
} from './types';

/**
 * Pure TypeScript simulation of Apache CouchDB's Incremental MapReduce Views & Mango Queries (`_find`).
 *
 * Authentic CouchDB indexing mechanics:
 * - Views are stored in a separate append-only B-Tree sorted by emitted key.
 * - Each view tracks `lastIndexedSeq`: when queried, CouchDB ONLY runs the `map(doc)` function
 *   on documents whose `seq > lastIndexedSeq` (incremental O(delta) indexing!).
 * - Built-in Erlang reducers (`_sum`, `_count`, `_stats`) aggregate sorted B-Tree ranges.
 * - Mango (`_find`) evaluates declarative JSON selectors (`$eq`, `$gte`, `$lte`).
 */

export const INITIAL_PRODUCTS: ProductDoc[] = [
  { _id: 'prod:101', _rev: '1-8a11c0', seq: 1, name: 'Espresso Beans', category: 'coffee', price: 18, stock: 42, active: true },
  { _id: 'prod:102', _rev: '1-3b7e22', seq: 2, name: 'Matcha Tin', category: 'tea', price: 24, stock: 19, active: true },
  { _id: 'prod:103', _rev: '1-91f0ab', seq: 3, name: 'Cold Brew Pack', category: 'coffee', price: 14, stock: 60, active: true },
  { _id: 'prod:104', _rev: '1-44d2e1', seq: 4, name: 'Ceramic Pour-Over', category: 'gear', price: 38, stock: 12, active: true },
  { _id: 'prod:105', _rev: '1-7c90b4', seq: 5, name: 'Chamomile Loose Leaf', category: 'tea', price: 16, stock: 28, active: true },
  { _id: 'prod:106', _rev: '1-5e19a8', seq: 6, name: 'Burr Grinder', category: 'gear', price: 95, stock: 7, active: false },
];

export function createEmptyViewIndex(name = '_design/catalog/_view/by_category'): ViewIndexState {
  return {
    name,
    lastIndexedSeq: 0,
    rows: [],
    totalMapCalls: 0,
  };
}

/**
 * Incremental MapReduce query:
 * 1. Identify only docs with `seq > index.lastIndexedSeq`.
 * 2. Run `map(doc)` (emits key = doc.category, value = doc.price) ONLY on dirty docs.
 * 3. Keep the B-Tree sorted by `(key, docId)`.
 * 4. Slice by optional `startKey` / `endKey` and apply optional `_sum`/`_count`/`_stats` reducer.
 */
export function queryViewIncremental(
  index: ViewIndexState,
  docs: ProductDoc[],
  options: ViewQueryOptions,
): ViewQueryResult {
  const dirtyDocs = docs.filter((d) => d.seq > index.lastIndexedSeq);
  const cachedDocs = docs.filter((d) => d.seq <= index.lastIndexedSeq);
  const dirtyIds = new Set(dirtyDocs.map((d) => d._id));
  const currentDocIds = new Set(docs.map((d) => d._id));

  // Keep existing cached rows for unchanged docs
  const retainedRows = index.rows.filter(
    (row) => currentDocIds.has(row.docId) && !dirtyIds.has(row.docId),
  );

  // Run map(doc) ONLY on new/updated docs
  const newlyEmitted: EmittedViewRow[] = [];
  for (const doc of dirtyDocs) {
    if (doc.active) {
      newlyEmitted.push({
        docId: doc._id,
        key: doc.category,
        value: doc.price,
        sourceSeq: doc.seq,
      });
    }
  }

  const allRows = [...retainedRows, ...newlyEmitted].sort((a, b) => {
    if (a.key !== b.key) return a.key < b.key ? -1 : 1;
    return a.docId < b.docId ? -1 : a.docId > b.docId ? 1 : 0;
  });

  const maxSeq = docs.reduce((acc, d) => Math.max(acc, d.seq), index.lastIndexedSeq);
  const nextIndex: ViewIndexState = {
    ...index,
    lastIndexedSeq: maxSeq,
    rows: allRows,
    totalMapCalls: index.totalMapCalls + dirtyDocs.length,
  };

  // Range slice on sorted B-Tree keys
  const sliced = allRows.filter((row) => {
    if (options.startKey && row.key < options.startKey) return false;
    if (options.endKey && row.key > options.endKey) return false;
    return true;
  });

  if (!options.reduce) {
    return {
      reindexedDocIds: dirtyDocs.map((d) => d._id),
      skippedCachedDocIds: cachedDocs.map((d) => d._id),
      rows: sliced.map((r) => ({ key: r.key, value: r.value, docId: r.docId })),
      indexState: nextIndex,
    };
  }

  const reduceValues = (values: number[]) => {
    if (options.reduceFn === '_count') {
      return values.length;
    }
    if (options.reduceFn === '_sum') {
      return values.reduce((acc, v) => acc + v, 0);
    }
    const sum = values.reduce((acc, v) => acc + v, 0);
    const min = values.length > 0 ? Math.min(...values) : 0;
    const max = values.length > 0 ? Math.max(...values) : 0;
    return { sum, count: values.length, min, max };
  };

  if (!options.group) {
    const vals = sliced.map((r) => r.value);
    return {
      reindexedDocIds: dirtyDocs.map((d) => d._id),
      skippedCachedDocIds: cachedDocs.map((d) => d._id),
      rows: vals.length > 0 ? [{ key: null, value: reduceValues(vals) }] : [],
      indexState: nextIndex,
    };
  }

  // Grouped reduce by emitted key
  const groups = new Map<string, number[]>();
  for (const row of sliced) {
    const list = groups.get(row.key) ?? [];
    list.push(row.value);
    groups.set(row.key, list);
  }

  const groupedRows = Array.from(groups.entries()).map(([key, vals]) => ({
    key,
    value: reduceValues(vals),
  }));

  return {
    reindexedDocIds: dirtyDocs.map((d) => d._id),
    skippedCachedDocIds: cachedDocs.map((d) => d._id),
    rows: groupedRows,
    indexState: nextIndex,
  };
}

export function runMangoFind(docs: ProductDoc[], selector: MangoSelector): MangoResult {
  const selectorJson: Record<string, string | number | boolean | Record<string, number>> = {};
  if (selector.category && selector.category !== 'all') {
    selectorJson.category = selector.category;
  }
  if (selector.minPrice !== undefined || selector.maxPrice !== undefined) {
    const priceCond: Record<string, number> = {};
    if (selector.minPrice !== undefined) priceCond.$gte = selector.minPrice;
    if (selector.maxPrice !== undefined) priceCond.$lte = selector.maxPrice;
    selectorJson.price = priceCond;
  }
  if (selector.activeOnly) {
    selectorJson.active = true;
  }

  const matchedDocs = docs.filter((doc) => {
    if (selector.category && selector.category !== 'all' && doc.category !== selector.category) {
      return false;
    }
    if (selector.minPrice !== undefined && doc.price < selector.minPrice) {
      return false;
    }
    if (selector.maxPrice !== undefined && doc.price > selector.maxPrice) {
      return false;
    }
    if (selector.activeOnly && !doc.active) {
      return false;
    }
    return true;
  });

  return {
    matchedDocs,
    docsExamined: docs.length,
    selectorJson,
  };
}
