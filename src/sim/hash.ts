/**
 * Pure deterministic hashing helpers used by CouchDB simulation engines:
 * - fnv1aHex: produces stable CouchDB-like short hex hashes for `_rev` tokens
 * - crc32: standard IEEE 802.3 CRC32 for CouchDB consistent shard ring placement
 */

const CRC32_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(input: string): number {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i) & 0xff;
    crc = CRC32_TABLE[(crc ^ code) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function toHex8(value: number): string {
  return (value >>> 0).toString(16).padStart(8, '0');
}

export function fnv1aHex(input: string, length = 8): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  // Mix a second round for extra entropy in 8-char hex output
  let hash2 = 0x84222325 ^ hash;
  for (let i = input.length - 1; i >= 0; i--) {
    hash2 ^= input.charCodeAt(i) + i;
    hash2 = Math.imul(hash2, 0x01000193) >>> 0;
  }
  const combined = toHex8(hash) + toHex8(hash2);
  return combined.slice(0, length);
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return (
    '{' +
    keys
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
      .join(',') +
    '}'
  );
}
