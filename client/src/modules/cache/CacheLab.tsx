import React, { useState, useEffect } from 'react';
import { Panel, Grid, Badge, Button, StatRow, Section } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { CacheEvent, CacheStateEvent } from 'brutalstack-shared';

const API = '/api/cache';

interface CacheEntry {
  key: string;
  value: unknown;
  freq?: number;
  expiresAt?: number;
  ttlRemaining?: number;
}

function CachePanel({ type, label }: { type: 'lru' | 'lfu' | 'ttl'; label: string }) {
  const [entries, setEntries] = useState<CacheEntry[]>([]);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [capacity, setCapacity] = useState(8);
  const [flashKey, setFlashKey] = useState<{ key: string; kind: 'hit' | 'miss' | 'evict' | 'set' | 'sweep' } | null>(null);

  const [getKey, setGetKey] = useState('');
  const [setKey, setSetKey] = useState('');
  const [setValue, setSetValue] = useState('');
  const [ttlMs, setTtlMs] = useState(5000);

  const { events } = useModuleSocket<CacheEvent>('cache');

  useEffect(() => {
    fetch(`${API}/${type}/state`).then(r => r.json()).then(d => {
      setEntries(d.entries);
      setHits(d.hits);
      setMisses(d.misses);
      setCapacity(d.capacity);
    });
  }, [type]);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];
    if (last.type !== 'state' || (last as CacheStateEvent).cacheType !== type) {
      // Handle non-state events for flash
      if ((last as CacheEvent & { cacheType?: string }).cacheType === type) {
        setFlashKey({ key: (last as { key: string }).key, kind: last.type as 'hit' | 'miss' | 'evict' | 'set' | 'sweep' });
        setTimeout(() => setFlashKey(null), 600);
      }
      return;
    }
    const e = last as CacheStateEvent;
    setEntries(e.entries as CacheEntry[]);
    setHits(e.hits);
    setMisses(e.misses);
    setCapacity(e.capacity);
  }, [events, type]);

  async function handleGet() {
    if (!getKey.trim()) return;
    await fetch(`${API}/${type}/get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: getKey }),
    });
    setGetKey('');
  }

  async function handleSet() {
    if (!setKey.trim()) return;
    await fetch(`${API}/${type}/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: setKey, value: setValue || `val_${Date.now()}`, ttlMs }),
    });
    setSetKey('');
  }

  async function handleReplay() {
    await fetch(`${API}/${type}/replay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n: 40, pattern: 'zipfian' }),
    });
  }

  const hitRate = hits + misses > 0 ? ((hits / (hits + misses)) * 100).toFixed(1) : '0.0';

  return (
    <Panel title={label}>
      {/* Stats */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', fontSize: '11px' }}>
        <span style={{ fontWeight: 700 }}>{hits + misses} OPS</span>
        <Badge variant="default">{hitRate}% HIT</Badge>
        {misses > 0 && <Badge variant="error">{misses} MISS</Badge>}
        <span style={{ marginLeft: 'auto', color: '#999' }}>{entries.length}/{capacity} slots</span>
      </div>

      {/* Cache Slots */}
      <div style={{ border: '2px solid #000', marginBottom: '8px' }}>
        {entries.length === 0 && (
          <div style={{ padding: '8px', color: '#999', fontSize: '12px', textAlign: 'center' }}>EMPTY CACHE</div>
        )}
        {entries.map((entry, i) => {
          const isEvicted = flashKey?.key === entry.key && flashKey.kind === 'evict';
          const isHit = flashKey?.key === entry.key && flashKey.kind === 'hit';
          const isMiss = flashKey?.key === entry.key && flashKey.kind === 'miss';
          const isNew = flashKey?.key === entry.key && flashKey.kind === 'set';

          return (
            <div
              key={entry.key}
              style={{
                display: 'flex',
                gap: '8px',
                padding: '5px 8px',
                borderBottom: i < entries.length - 1 ? '1px solid #e5e5e5' : 'none',
                background: isEvicted ? '#ff2b2b' : isHit ? '#000' : isNew ? '#e5e5e5' : '#fff',
                color: (isEvicted || isHit) ? '#fff' : '#000',
                transition: 'background 80ms linear',
                fontSize: '12px',
                alignItems: 'center',
              }}
            >
              <span style={{ color: isHit ? '#fff' : '#999', minWidth: '20px', fontSize: '11px' }}>#{i + 1}</span>
              <span style={{ fontWeight: 700, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.key}</span>
              {entry.freq !== undefined && (
                <Badge variant="grey" style={{ fontSize: '10px' }}>freq:{entry.freq}</Badge>
              )}
              {entry.ttlRemaining !== undefined && entry.ttlRemaining !== -1 && (
                <span style={{ fontSize: '10px', color: isEvicted ? '#fff' : '#999' }}>
                  {Math.ceil(entry.ttlRemaining / 1000)}s
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '4px' }}>
          <input
            value={getKey}
            onChange={e => setGetKey(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleGet()}
            placeholder="GET key..."
            style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', flex: 1, borderRadius: 0, outline: 'none' }}
          />
          <Button onClick={handleGet} variant="secondary" style={{ padding: '4px 8px', fontSize: '11px' }}>GET</Button>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <input
            value={setKey}
            onChange={e => setSetKey(e.target.value)}
            placeholder="SET key..."
            style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', flex: 1, borderRadius: 0, outline: 'none' }}
          />
          <input
            value={setValue}
            onChange={e => setSetValue(e.target.value)}
            placeholder="value"
            style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', width: '80px', borderRadius: 0, outline: 'none' }}
          />
          {type === 'ttl' && (
            <input
              type="number"
              value={ttlMs}
              onChange={e => setTtlMs(parseInt(e.target.value) || 5000)}
              style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', width: '70px', borderRadius: 0 }}
              title="TTL in ms"
            />
          )}
          <Button onClick={handleSet} style={{ padding: '4px 8px', fontSize: '11px' }}>SET</Button>
        </div>
        <Button onClick={handleReplay} variant="secondary" style={{ fontSize: '11px' }}>
          ▶ ZIPFIAN REPLAY
        </Button>
      </div>
    </Panel>
  );
}

export default function CacheLab() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ fontSize: '13px', color: '#555', padding: '8px', border: '1px solid #e5e5e5', background: '#f8f8f8' }}>
        Three real cache implementations. Red = evicted. Green pulse = hit. Use ZIPFIAN REPLAY to drive all three with identical skewed traffic and compare eviction behavior.
      </div>

      <Grid cols={3} gap={16}>
        <CachePanel type="lru" label="LRU Cache (Least Recently Used)" />
        <CachePanel type="lfu" label="LFU Cache (Least Frequently Used)" />
        <CachePanel type="ttl" label="TTL Cache (Time-to-Live)" />
      </Grid>
    </div>
  );
}
