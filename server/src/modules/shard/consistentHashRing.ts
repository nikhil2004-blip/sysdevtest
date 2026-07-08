/**
 * Consistent Hashing Ring
 * - Virtual nodes per shard for load balance
 * - Binary search for O(log n) lookup
 * - fnv1a hash for key/vnode placement
 */

import { fnv1a } from '../bloom/hashFns';

const VIRTUAL_NODES_PER_SHARD = 100;

interface VNode {
  hashValue: number;
  shardId: string;
  vnodeIndex: number;
}

export class ConsistentHashRing {
  private ring: VNode[] = []; // sorted by hashValue
  private shards: Set<string> = new Set();

  addShard(shardId: string): void {
    if (this.shards.has(shardId)) return;
    this.shards.add(shardId);
    for (let i = 0; i < VIRTUAL_NODES_PER_SHARD; i++) {
      const hashValue = fnv1a(`${shardId}#${i}`);
      this.ring.push({ hashValue, shardId, vnodeIndex: i });
    }
    this.ring.sort((a, b) => a.hashValue - b.hashValue);
  }

  removeShard(shardId: string): void {
    this.shards.delete(shardId);
    this.ring = this.ring.filter(v => v.shardId !== shardId);
  }

  /** Lookup which shard a key belongs to (clockwise lookup) */
  lookup(key: string): { shardId: string; hash: number; vnodeHash: number } | null {
    if (this.ring.length === 0) return null;
    const hash = fnv1a(key);
    // Binary search for first vnode >= hash (wrap to first if none)
    let lo = 0, hi = this.ring.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.ring[mid].hashValue < hash) lo = mid + 1;
      else hi = mid;
    }
    const vnode = this.ring[lo % this.ring.length];
    return { shardId: vnode.shardId, hash, vnodeHash: vnode.hashValue };
  }

  getShards(): string[] {
    return [...this.shards];
  }

  getRingPoints(): Array<{ hashValue: number; shardId: string; isVirtual: boolean }> {
    return this.ring.map(v => ({
      hashValue: v.hashValue,
      shardId: v.shardId,
      isVirtual: true,
    }));
  }

  /** Compute which keys would need to move if a shard is added/removed */
  computeMovedKeys(keys: string[], oldShardMap: Map<string, string>): string[] {
    const moved: string[] = [];
    for (const key of keys) {
      const result = this.lookup(key);
      const newShard = result?.shardId ?? '';
      const oldShard = oldShardMap.get(key) ?? '';
      if (newShard !== oldShard) moved.push(key);
    }
    return moved;
  }
}
