import { Router, Request, Response } from 'express';
import { LRUCache } from './lru';
import { LFUCache } from './lfu';
import { TTLCache } from './ttl';
import { eventBus } from '../../ws/eventBus';
import type { CacheGetDto, CacheSetDto, CacheEvictEvent, CacheHitEvent, CacheMissEvent, CacheSetEvent, CacheSweepEvent, CacheStateEvent } from 'brutalstack-shared';

// Singleton cache instances
export const lruCache = new LRUCache(8);
export const lfuCache = new LFUCache(8);
export const ttlCache = new TTLCache(8, (evictedKeys) => {
  const sweepEvent: CacheSweepEvent = {
    type: 'sweep',
    cacheType: 'ttl',
    evictedKeys,
    ts: Date.now(),
  };
  eventBus.emit('cache', sweepEvent);
  emitState('ttl');
});

function emitState(cacheType: 'lru' | 'lfu' | 'ttl') {
  let entries: Array<{ key: string; value: unknown; freq?: number; expiresAt?: number }> = [];
  let hits = 0, misses = 0, capacity = 8;

  if (cacheType === 'lru') {
    entries = lruCache.getEntries();
    hits = lruCache.hits; misses = lruCache.misses; capacity = lruCache.capacity;
  } else if (cacheType === 'lfu') {
    entries = lfuCache.getEntries();
    hits = lfuCache.hits; misses = lfuCache.misses; capacity = lfuCache.capacity;
  } else {
    entries = ttlCache.getEntries().map(e => ({ ...e }));
    hits = ttlCache.hits; misses = ttlCache.misses; capacity = ttlCache.capacity;
  }

  const stateEvent: CacheStateEvent = { type: 'state', cacheType, entries, hits, misses, capacity };
  eventBus.emit('cache', stateEvent);
}

export function cacheRoutes(): Router {
  const router = Router();

  // POST /api/cache/:type/get
  router.post('/:type/get', (req: Request, res: Response) => {
    const type = req.params['type'] as 'lru' | 'lfu' | 'ttl';
    const { key } = req.body as CacheGetDto;
    if (!key) return res.status(400).json({ error: 'key required' });

    let value: unknown;
    if (type === 'lru') value = lruCache.get(key);
    else if (type === 'lfu') value = lfuCache.get(key);
    else value = ttlCache.get(key);

    if (value === undefined) {
      eventBus.emit('cache', { type: 'miss', cacheType: type, key } as CacheMissEvent);
    } else {
      eventBus.emit('cache', { type: 'hit', cacheType: type, key, value } as CacheHitEvent);
    }
    emitState(type);
    return res.json({ hit: value !== undefined, value: value ?? null });
  });

  // POST /api/cache/:type/set
  router.post('/:type/set', (req: Request, res: Response) => {
    const type = req.params['type'] as 'lru' | 'lfu' | 'ttl';
    const { key, value, ttlMs } = req.body as CacheSetDto;
    if (!key) return res.status(400).json({ error: 'key required' });

    let evicted: string | null = null;
    if (type === 'lru') evicted = lruCache.set(key, value);
    else if (type === 'lfu') evicted = lfuCache.set(key, value);
    else evicted = ttlCache.set(key, value, ttlMs ?? 5000);

    eventBus.emit('cache', { type: 'set', cacheType: type, key, value } as CacheSetEvent);
    if (evicted) {
      eventBus.emit('cache', { type: 'evict', cacheType: type, key: evicted, reason: 'capacity' } as CacheEvictEvent);
    }
    emitState(type);
    return res.json({ success: true, evicted });
  });

  // POST /api/cache/:type/replay — Zipfian traffic pattern
  router.post('/:type/replay', async (req: Request, res: Response) => {
    const type = req.params['type'] as 'lru' | 'lfu' | 'ttl';
    const { n = 50 } = req.body as { n?: number; pattern?: string };

    // Zipfian distribution: access probability ~ 1/rank
    const keys = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa'];
    const zipfianRequests: string[] = [];
    for (let rank = 1; rank <= keys.length; rank++) {
      // Zipf: weight = 1/rank
      const count = Math.max(1, Math.round(n / (rank * 2)));
      for (let j = 0; j < count; j++) {
        zipfianRequests.push(keys[rank - 1]);
      }
    }
    // Shuffle
    for (let i = zipfianRequests.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [zipfianRequests[i], zipfianRequests[j]] = [zipfianRequests[j], zipfianRequests[i]];
    }

    // Set initial values
    keys.forEach((k, i) => {
      const val = `value_${i}`;
      if (type === 'lru') lruCache.set(k, val);
      else if (type === 'lfu') lfuCache.set(k, val);
      else ttlCache.set(k, val, 30000);
    });

    // Replay access pattern
    for (const key of zipfianRequests.slice(0, n)) {
      await new Promise(r => setTimeout(r, 30));
      let value: unknown;
      if (type === 'lru') value = lruCache.get(key);
      else if (type === 'lfu') value = lfuCache.get(key);
      else value = ttlCache.get(key);

      if (value === undefined) {
        eventBus.emit('cache', { type: 'miss', cacheType: type, key } as CacheMissEvent);
      } else {
        eventBus.emit('cache', { type: 'hit', cacheType: type, key, value } as CacheHitEvent);
      }
      emitState(type);
    }

    return res.json({ replayed: Math.min(n, zipfianRequests.length) });
  });

  // GET /api/cache/:type/state
  router.get('/:type/state', (req: Request, res: Response) => {
    const type = req.params['type'] as 'lru' | 'lfu' | 'ttl';
    let entries: Array<{ key: string; value: unknown; freq?: number; expiresAt?: number }> = [];
    let hits = 0, misses = 0, capacity = 8;
    if (type === 'lru') {
      entries = lruCache.getEntries();
      hits = lruCache.hits; misses = lruCache.misses; capacity = lruCache.capacity;
    } else if (type === 'lfu') {
      entries = lfuCache.getEntries();
      hits = lfuCache.hits; misses = lfuCache.misses; capacity = lfuCache.capacity;
    } else {
      entries = ttlCache.getEntries();
      hits = ttlCache.hits; misses = ttlCache.misses; capacity = ttlCache.capacity;
    }
    return res.json({ entries, hits, misses, capacity });
  });

  // POST /api/cache/:type/configure
  router.post('/:type/configure', (req: Request, res: Response) => {
    const type = req.params['type'] as 'lru' | 'lfu' | 'ttl';
    return res.json({ message: `Configure ${type} cache not yet implemented` });
  });

  return router;
}
