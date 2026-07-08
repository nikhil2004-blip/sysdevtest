/**
 * Real Bloom Filter implementation.
 * - Bit array: Uint8Array packed (bitwise), NOT one-byte-per-bit
 * - k hash positions via Kirsch-Mitzenmacher double hashing
 * - Optimal m and k computed from n and target FP rate
 */

import { getHashIndices } from './hashFns';

export class BloomFilter {
  m: number;           // total bit array size in bits
  k: number;           // number of hash functions
  n: number;           // items inserted so far
  private bits: Uint8Array;  // packed bit array (m bits in ceil(m/8) bytes)

  constructor(m: number, k: number) {
    this.m = m;
    this.k = k;
    this.n = 0;
    this.bits = new Uint8Array(Math.ceil(m / 8));
  }

  /** Set bit at position i (packed bit array) */
  private setBit(i: number): void {
    this.bits[i >> 3] |= 1 << (i & 7);
  }

  /** Test bit at position i */
  private getBit(i: number): boolean {
    return (this.bits[i >> 3] & (1 << (i & 7))) !== 0;
  }

  /** Insert key, returns which indices were set and which were already set */
  insert(key: string): {
    indices: number[];
    hashFns: string[];
    alreadySet: boolean[];
  } {
    const { indices, hashFns } = getHashIndices(key, this.m, this.k);
    const alreadySet = indices.map(i => this.getBit(i));
    indices.forEach(i => this.setBit(i));
    this.n++;
    return { indices, hashFns, alreadySet };
  }

  /** Check membership. Returns bits checked and verdict. */
  mightContain(key: string): {
    possiblyPresent: boolean;
    bits: { index: number; isSet: boolean; hashFn: string }[];
  } {
    const { indices, hashFns } = getHashIndices(key, this.m, this.k);
    const bits = indices.map((index, i) => ({
      index,
      isSet: this.getBit(index),
      hashFn: hashFns[i],
    }));
    const possiblyPresent = bits.every(b => b.isSet);
    return { possiblyPresent, bits };
  }

  /** Number of bits currently set to 1 */
  get bitsSet(): number {
    let count = 0;
    for (let i = 0; i < this.m; i++) {
      if (this.getBit(i)) count++;
    }
    return count;
  }

  /** Fill ratio: bitsSet / m */
  get fillRatio(): number {
    return this.bitsSet / this.m;
  }

  /** Theoretical false positive rate: (1 - e^(-k*n/m))^k */
  get theoreticalFp(): number {
    if (this.n === 0) return 0;
    return Math.pow(1 - Math.exp(-this.k * this.n / this.m), this.k);
  }

  /** Measure empirical FP rate by probing N random keys not in the filter */
  measureEmpiricalFp(probeCount = 500): number {
    if (this.n === 0) return 0;
    let falsePositives = 0;
    for (let i = 0; i < probeCount; i++) {
      // Generate a key that's extremely unlikely to have been inserted
      const probeKey = `__probe_${Math.random().toString(36).slice(2)}_${i}`;
      const { possiblyPresent } = this.mightContain(probeKey);
      if (possiblyPresent) falsePositives++;
    }
    return falsePositives / probeCount;
  }

  /** Get entire bit array as a flat boolean array (for UI visualization) */
  getBitArray(): boolean[] {
    const arr: boolean[] = [];
    for (let i = 0; i < this.m; i++) {
      arr.push(this.getBit(i));
    }
    return arr;
  }

  /** Compute optimal m and k given n and target FP rate */
  static computeOptimal(n: number, targetFp: number): { m: number; k: number } {
    const ln2 = Math.LN2;
    const m = Math.ceil(-(n * Math.log(targetFp)) / (ln2 * ln2));
    const k = Math.max(1, Math.round((m / n) * ln2));
    return { m, k };
  }

  /** Reset the filter (new empty state) */
  reset(m?: number, k?: number): void {
    if (m !== undefined) this.m = m;
    if (k !== undefined) this.k = k;
    this.bits = new Uint8Array(Math.ceil(this.m / 8));
    this.n = 0;
  }
}
