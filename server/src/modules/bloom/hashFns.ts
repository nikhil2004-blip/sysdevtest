/**
 * Hand-rolled hash functions for the Bloom Filter.
 * Implements fnv1a, djb2, and murmurLite — no crypto lib.
 * Used via double hashing: index_i = (h1 + i * h2) mod m
 * (Kirsch-Mitzenmacher technique for k independent positions)
 */

/** FNV-1a 32-bit hash */
export function fnv1a(str: string): number {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    // FNV prime: 0x01000193 (16777619)
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0; // unsigned 32-bit
}

/** DJB2 hash (Daniel J. Bernstein) */
export function djb2(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    // hash * 33 + c
    hash = Math.imul(hash, 33) ^ str.charCodeAt(i);
  }
  return hash >>> 0;
}

/** MurmurHash3-inspired 32-bit hash (hand-rolled, no lib) */
export function murmurLite(str: string): number {
  let h = 0xdeadbeef;
  for (let i = 0; i < str.length; i++) {
    let k = str.charCodeAt(i);
    k = Math.imul(k, 0xcc9e2d51);
    k = (k << 15) | (k >>> 17);
    k = Math.imul(k, 0x1b873593);
    h ^= k;
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  h ^= str.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Generate k bit positions for a key using double hashing */
export function getHashIndices(
  key: string,
  m: number,
  k: number
): { indices: number[]; hashFns: string[] } {
  const h1 = fnv1a(key);
  const h2 = djb2(key);
  const indices: number[] = [];
  const hashFns: string[] = [];

  for (let i = 0; i < k; i++) {
    // Kirsch-Mitzenmacher double hashing: (h1 + i*h2) mod m
    const idx = ((h1 + i * h2) % m + m) % m;
    indices.push(idx);
    if (i === 0) hashFns.push('fnv1a');
    else if (i === 1) hashFns.push('djb2');
    else hashFns.push(`dh(${i})`);
  }

  return { indices, hashFns };
}
