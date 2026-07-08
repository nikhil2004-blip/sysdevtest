/**
 * TTL Cache — lazy + active expiration
 * HashMap<key, {value, expiresAt}> 
 * Lazy: check on get()
 * Active: setInterval sweep every 1s, emits 'sweep' WS event
 */

export class TTLCache {
  readonly capacity: number;
  private store: Map<string, { value: unknown; expiresAt: number }> = new Map();
  private sweepInterval: ReturnType<typeof setInterval> | null = null;
  hits = 0;
  misses = 0;
  private onSweep?: (evictedKeys: string[]) => void;

  constructor(capacity: number, onSweep?: (evictedKeys: string[]) => void) {
    this.capacity = capacity;
    this.onSweep = onSweep;
    this.startSweep();
  }

  private startSweep(): void {
    this.sweepInterval = setInterval(() => {
      this.activeSweep();
    }, 1000);
  }

  private activeSweep(): void {
    const now = Date.now();
    const evicted: string[] = [];
    for (const [key, entry] of this.store) {
      if (entry.expiresAt !== -1 && now > entry.expiresAt) {
        this.store.delete(key);
        evicted.push(key);
      }
    }
    if (evicted.length > 0 && this.onSweep) {
      this.onSweep(evicted);
    }
  }

  get(key: string): unknown | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return undefined;
    }
    // Lazy expiration
    if (entry.expiresAt !== -1 && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return undefined;
    }
    this.hits++;
    return entry.value;
  }

  set(key: string, value: unknown, ttlMs = 5000): string | null {
    let evictedKey: string | null = null;
    // If at capacity and key is new, evict oldest expiry
    if (!this.store.has(key) && this.store.size >= this.capacity) {
      let earliest = Infinity;
      let evictTarget = '';
      for (const [k, v] of this.store) {
        if (v.expiresAt < earliest) {
          earliest = v.expiresAt;
          evictTarget = k;
        }
      }
      if (evictTarget) {
        this.store.delete(evictTarget);
        evictedKey = evictTarget;
      }
    }
    this.store.set(key, {
      value,
      expiresAt: ttlMs === -1 ? -1 : Date.now() + ttlMs,
    });
    return evictedKey;
  }

  getEntries(): Array<{ key: string; value: unknown; expiresAt: number; ttlRemaining: number }> {
    const now = Date.now();
    return [...this.store.entries()].map(([key, entry]) => ({
      key,
      value: entry.value,
      expiresAt: entry.expiresAt,
      ttlRemaining: entry.expiresAt === -1 ? -1 : Math.max(0, entry.expiresAt - now),
    }));
  }

  get size(): number {
    return this.store.size;
  }

  destroy(): void {
    if (this.sweepInterval) clearInterval(this.sweepInterval);
  }
}
