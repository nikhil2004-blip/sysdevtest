// ================================================================
// BrutalStack — Shared TypeScript types for all WS events & DTOs
// Used by both server and client — no `any` anywhere
// ================================================================

// ─── Bloom Filter ───────────────────────────────────────────────
export interface BloomBitSetEvent {
  type: 'bitSet';
  indices: number[];       // the k bit positions that were set
  hashFns: string[];       // names of hash functions used
  key: string;
  alreadySet: boolean[];   // which bits were already set before this insert
}

export interface BloomCheckTraceEvent {
  type: 'checkTrace';
  key: string;
  bits: { index: number; isSet: boolean; hashFn: string }[];
  possiblyPresent: boolean;
}

export interface BloomStatsEvent {
  type: 'stats';
  m: number;               // bit array size
  k: number;               // hash count
  n: number;               // items inserted
  fillRatio: number;
  theoreticalFp: number;
  empiricalFp: number;
}

export type BloomEvent = BloomBitSetEvent | BloomCheckTraceEvent | BloomStatsEvent;

// ─── Cache ──────────────────────────────────────────────────────
export interface CacheEvictEvent {
  type: 'evict';
  cacheType: 'lru' | 'lfu' | 'ttl';
  key: string;
  reason: 'capacity' | 'expired';
}

export interface CacheHitEvent {
  type: 'hit';
  cacheType: 'lru' | 'lfu' | 'ttl';
  key: string;
  value: unknown;
}

export interface CacheMissEvent {
  type: 'miss';
  cacheType: 'lru' | 'lfu' | 'ttl';
  key: string;
}

export interface CacheSweepEvent {
  type: 'sweep';
  cacheType: 'ttl';
  evictedKeys: string[];
  ts: number;
}

export interface CacheSetEvent {
  type: 'set';
  cacheType: 'lru' | 'lfu' | 'ttl';
  key: string;
  value: unknown;
}

export interface CacheStateEvent {
  type: 'state';
  cacheType: 'lru' | 'lfu' | 'ttl';
  entries: Array<{ key: string; value: unknown; freq?: number; expiresAt?: number }>;
  hits: number;
  misses: number;
  capacity: number;
}

export type CacheEvent = CacheEvictEvent | CacheHitEvent | CacheMissEvent | CacheSweepEvent | CacheSetEvent | CacheStateEvent;

// ─── Sharding ───────────────────────────────────────────────────
export interface ShardRemapEvent {
  type: 'remap';
  movedKeys: string[];
  consistentMovedCount: number;
  naiveMovedCount: number;
  totalKeys: number;
  operation: 'add' | 'remove';
  shardId: string;
}

export interface ShardStateEvent {
  type: 'state';
  ring: Array<{ shardId: string; hashValue: number; isVirtual: boolean }>;
  shards: string[];
  keys: Array<{ key: string; hash: number; shardId: string }>;
}

export type ShardEvent = ShardRemapEvent | ShardStateEvent;

// ─── Rate Limiter ────────────────────────────────────────────────
export interface RateLimitAdmitEvent {
  type: 'admit';
  ts: number;
  clientId: string;
  tokensRemaining?: number;
  algo: 'tokenBucket' | 'slidingWindow';
}

export interface RateLimitRejectEvent {
  type: 'reject';
  ts: number;
  clientId: string;
  tokensRemaining?: number;
  algo: 'tokenBucket' | 'slidingWindow';
}

export interface RateLimitStateEvent {
  type: 'state';
  algo: 'tokenBucket' | 'slidingWindow';
  capacity?: number;
  tokens?: number;
  refillRate?: number;
  windowMs?: number;
  limit?: number;
}

export type RateLimitEvent = RateLimitAdmitEvent | RateLimitRejectEvent | RateLimitStateEvent;

// ─── Load Balancer ───────────────────────────────────────────────
export interface LBDispatchEvent {
  type: 'dispatch';
  workerId: string;
  inFlight: number;
  requestId: string;
  strategy: string;
}

export interface LBCompleteEvent {
  type: 'complete';
  workerId: string;
  requestId: string;
  latencyMs: number;
  inFlight: number;
}

export interface LBHealthChangeEvent {
  type: 'healthChange';
  workerId: string;
  healthy: boolean;
}

export interface LBStateEvent {
  type: 'state';
  workers: Array<{ id: string; healthy: boolean; inFlight: number; weight: number; totalRequests: number }>;
  strategy: string;
}

export type LBEvent = LBDispatchEvent | LBCompleteEvent | LBHealthChangeEvent | LBStateEvent;

// ─── Gateway / Reverse Proxy ─────────────────────────────────────
export interface GatewayStageEvent {
  type: 'stage';
  requestId: string;
  stage: 'auth' | 'rateLimit' | 'route' | 'handler';
  pass: boolean;
  reason?: string;
  ts: number;
}

export interface GatewayRequestEvent {
  type: 'request';
  requestId: string;
  method: string;
  path: string;
  ts: number;
}

export type GatewayEvent = GatewayStageEvent | GatewayRequestEvent;

// ─── Inverted Index ──────────────────────────────────────────────
export interface IndexQueryTraceEvent {
  type: 'queryTrace';
  query: string;
  tokens: string[];
  mode: 'index' | 'scan';
  postings: Array<{ term: string; docCount: number }>;
  results: Array<{ docId: number; title: string; score: number }>;
  tookMs: number;
}

export type IndexEvent = IndexQueryTraceEvent;

// ─── Message Queue ───────────────────────────────────────────────
export interface QueuePublishEvent {
  type: 'publish';
  topic: string;
  offset: number;
  payload: unknown;
  ts: number;
}

export interface QueueConsumeEvent {
  type: 'consume';
  topic: string;
  groupId: string;
  offset: number;
  payload: unknown;
}

export interface QueueAckEvent {
  type: 'ack';
  topic: string;
  groupId: string;
  offset: number;
}

export interface QueueStateEvent {
  type: 'state';
  topics: Array<{
    name: string;
    logLength: number;
    consumerGroups: Array<{ groupId: string; offset: number; lag: number }>;
  }>;
}

export type QueueEvent = QueuePublishEvent | QueueConsumeEvent | QueueAckEvent | QueueStateEvent;

// ─── WS client → server messages ────────────────────────────────
export interface WsSubscribeMessage {
  type: 'subscribe';
  topic: string;
  groupId: string;
}

export interface WsAckMessage {
  type: 'ack';
  topic: string;
  groupId: string;
  offset: number;
}

export type WsClientMessage = WsSubscribeMessage | WsAckMessage;

// ─── REST DTOs ───────────────────────────────────────────────────
export interface BloomInsertDto { key: string }
export interface BloomCheckResult {
  possiblyPresent: boolean;
  bitsChecked: Array<{ index: number; isSet: boolean; hashFn: string }>;
}
export interface BloomStatsResult {
  m: number; k: number; n: number;
  fillRatio: number;
  theoreticalFp: number;
  empiricalFp: number;
  bitsSet: number;
}
export interface BloomConfigureDto {
  m?: number;
  k?: number;
  n?: number;
  targetFpRate?: number;
}

export interface CacheGetDto { key: string }
export interface CacheSetDto { key: string; value: unknown; ttlMs?: number }

export interface ShardLookupResult { shardId: string; hash: number; vnodeHash: number }

export interface RateLimitHitDto { clientId: string }
export interface RateLimitConfigureDto {
  algo: 'tokenBucket' | 'slidingWindow';
  capacity?: number;
  refillRatePerSec?: number;
  windowMs?: number;
  limit?: number;
}

export interface LBRequestResult { workerId: string; requestId: string }

export interface IndexSearchResult {
  results: Array<{ docId: number; title: string; snippet: string; score: number }>;
  tookMs: number;
  mode: 'index' | 'scan';
  tokens: string[];
}
