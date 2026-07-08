import { fnv1a } from '../bloom/hashFns';

/** Naive modulo-N sharding for comparison */
export function naiveModHash(key: string, n: number): number {
  return fnv1a(key) % n;
}

export function computeNaiveMovedKeys(keys: string[], oldN: number, newN: number): number {
  let moved = 0;
  for (const key of keys) {
    const oldShard = naiveModHash(key, oldN);
    const newShard = naiveModHash(key, newN);
    if (oldShard !== newShard) moved++;
  }
  return moved;
}
