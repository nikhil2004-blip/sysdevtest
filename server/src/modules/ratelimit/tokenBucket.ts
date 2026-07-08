/**
 * Token Bucket Rate Limiter
 * capacity: max tokens, refillRatePerSec: tokens/sec, 
 * tokens drain by 1 per admitted request, refill over time
 */
export class TokenBucket {
  capacity: number;
  refillRatePerSec: number;
  tokens: number;
  private lastRefillTs: number;

  constructor(capacity: number, refillRatePerSec: number) {
    this.capacity = capacity;
    this.refillRatePerSec = refillRatePerSec;
    this.tokens = capacity;
    this.lastRefillTs = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefillTs) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRatePerSec);
    this.lastRefillTs = now;
  }

  /** Returns true if admitted, false if rejected */
  tryConsume(): { admitted: boolean; tokensRemaining: number } {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { admitted: true, tokensRemaining: this.tokens };
    }
    return { admitted: false, tokensRemaining: this.tokens };
  }

  configure(capacity: number, refillRatePerSec: number): void {
    this.capacity = capacity;
    this.refillRatePerSec = refillRatePerSec;
    this.tokens = capacity;
    this.lastRefillTs = Date.now();
  }
}

/**
 * Sliding Window Log Rate Limiter
 * Per-client deque of request timestamps; drop older than windowMs
 */
export class SlidingWindowLog {
  windowMs: number;
  limit: number;
  private logs: Map<string, number[]> = new Map();

  constructor(windowMs: number, limit: number) {
    this.windowMs = windowMs;
    this.limit = limit;
  }

  tryConsume(clientId: string): { admitted: boolean; count: number } {
    const now = Date.now();
    let timestamps = this.logs.get(clientId) ?? [];
    // Drop old timestamps outside the window
    timestamps = timestamps.filter(ts => now - ts < this.windowMs);
    if (timestamps.length < this.limit) {
      timestamps.push(now);
      this.logs.set(clientId, timestamps);
      return { admitted: true, count: timestamps.length };
    }
    this.logs.set(clientId, timestamps);
    return { admitted: false, count: timestamps.length };
  }

  configure(windowMs: number, limit: number): void {
    this.windowMs = windowMs;
    this.limit = limit;
    this.logs.clear();
  }
}
