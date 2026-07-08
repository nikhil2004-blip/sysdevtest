import React, { useState, useEffect, useRef } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { ShardEvent, ShardStateEvent, ShardRemapEvent } from 'brutalstack-shared';

const API = '/api/shard';
const TAU = Math.PI * 2;
const RING_R = 120;

export default function ShardSimulator() {
  const { events } = useModuleSocket<ShardEvent>('shard');
  const [shards, setShards] = useState<string[]>(['shard-A', 'shard-B', 'shard-C']);
  const [keys, setKeys] = useState<Array<{ key: string; hash: number; shardId: string }>>([]);
  const [lastRemap, setLastRemap] = useState<ShardRemapEvent | null>(null);
  const [newShardId, setNewShardId] = useState('shard-D');
  const [lookupKey, setLookupKey] = useState('');
  const [lookupResult, setLookupResult] = useState<{ shardId: string; hash: number } | null>(null);
  const [highlightedKeys, setHighlightedKeys] = useState<Set<string>>(new Set());

  // Load initial state
  useEffect(() => {
    fetch(`${API}/state`).then(r => r.json()).then(d => {
      setShards(d.shards);
      setKeys(d.keys ?? []);
    });
    // Seed some initial keys
    fetch(`${API}/seed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: Array.from({ length: 20 }, (_, i) => `key_${i}`) }),
    }).then(() => fetch(`${API}/state`).then(r => r.json()).then(d => {
      setShards(d.shards);
      setKeys(d.keys ?? []);
    }));
  }, []);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];
    if (last.type === 'state') {
      const e = last as ShardStateEvent;
      setShards(e.shards);
      setKeys(e.keys);
    }
    if (last.type === 'remap') {
      const e = last as ShardRemapEvent;
      setLastRemap(e);
      setHighlightedKeys(new Set(e.movedKeys));
      setTimeout(() => setHighlightedKeys(new Set()), 2000);
    }
  }, [events]);

  async function handleLookup() {
    if (!lookupKey.trim()) return;
    const res = await fetch(`${API}/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: lookupKey }),
    }).then(r => r.json());
    setLookupResult(res);
    setHighlightedKeys(new Set([lookupKey]));
    setTimeout(() => setHighlightedKeys(new Set()), 2000);
  }

  async function handleAddShard() {
    if (!newShardId.trim() || shards.includes(newShardId)) return;
    await fetch(`${API}/addNode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shardId: newShardId }),
    });
  }

  async function handleRemoveShard(shardId: string) {
    if (shards.length <= 1) return;
    await fetch(`${API}/removeNode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shardId }),
    });
  }

  // Color per shard
  const SHARD_COLORS: Record<string, string> = {};
  const PALETTE = ['#000', '#555', '#999', '#333', '#777'];
  shards.forEach((s, i) => { SHARD_COLORS[s] = PALETTE[i % PALETTE.length]; });

  // Place shards evenly on ring
  const shardAngles: Record<string, number> = {};
  shards.forEach((s, i) => { shardAngles[s] = (i / shards.length) * TAU - Math.PI / 2; });

  // Place keys on ring proportional to hash (normalized to 0..1)
  const maxHash = 0xffffffff;
  function hashToAngle(hash: number): number {
    return (hash / maxHash) * TAU - Math.PI / 2;
  }

  const CX = 160, CY = 150;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Grid cols={2} gap={16}>
        {/* Ring Diagram */}
        <Panel title="Consistent Hash Ring">
          <svg width="320" height="300" style={{ display: 'block', margin: '0 auto' }}>
            {/* Ring circle */}
            <circle cx={CX} cy={CY} r={RING_R} fill="none" stroke="#000" strokeWidth="2" />

            {/* Key dots on ring */}
            {keys.map(({ key, hash, shardId }) => {
              const angle = hashToAngle(hash);
              const x = CX + (RING_R - 8) * Math.cos(angle);
              const y = CY + (RING_R - 8) * Math.sin(angle);
              const isHighlighted = highlightedKeys.has(key);
              return (
                <g key={key}>
                  <circle
                    cx={x} cy={y} r={isHighlighted ? 5 : 3}
                    fill={isHighlighted ? '#ff2b2b' : SHARD_COLORS[shardId] ?? '#000'}
                    stroke="#fff" strokeWidth="1"
                  />
                  {isHighlighted && (
                    <text x={x + 6} y={y + 4} fontSize="9" fill="#ff2b2b">{key}</text>
                  )}
                </g>
              );
            })}

            {/* Shard nodes on ring */}
            {shards.map(shard => {
              const angle = shardAngles[shard] ?? 0;
              const x = CX + RING_R * Math.cos(angle);
              const y = CY + RING_R * Math.sin(angle);
              const isTarget = lookupResult?.shardId === shard;
              return (
                <g key={shard}>
                  <rect
                    x={x - 20} y={y - 10}
                    width={40} height={20}
                    fill={isTarget ? '#000' : '#fff'}
                    stroke="#000" strokeWidth={isTarget ? 3 : 2}
                  />
                  <text
                    x={x} y={y + 4}
                    textAnchor="middle" fontSize="9"
                    fill={isTarget ? '#fff' : '#000'}
                    fontFamily="var(--font-mono)" fontWeight="700"
                  >
                    {shard.replace('shard-', '')}
                  </text>
                </g>
              );
            })}

            {/* Center label */}
            <text x={CX} y={CY} textAnchor="middle" fontSize="11" fill="#999" fontFamily="var(--font-mono)">
              HASH RING
            </text>
            <text x={CX} y={CY + 16} textAnchor="middle" fontSize="9" fill="#ccc" fontFamily="var(--font-mono)">
              {keys.length} keys
            </text>
          </svg>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', fontSize: '11px' }}>
            {shards.map(s => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <div style={{ width: 10, height: 10, background: SHARD_COLORS[s] ?? '#000', border: '1px solid #000' }} />
                <span>{s}</span>
              </div>
            ))}
          </div>
        </Panel>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Lookup */}
          <Panel title="Key Lookup">
            <div style={{ display: 'flex', gap: '4px' }}>
              <input
                value={lookupKey}
                onChange={e => setLookupKey(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLookup()}
                placeholder="Key to route..."
                style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', flex: 1, borderRadius: 0, outline: 'none' }}
              />
              <Button onClick={handleLookup} variant="secondary">ROUTE</Button>
            </div>
            {lookupResult && (
              <div style={{ marginTop: '8px', padding: '6px', border: '2px solid #000', background: '#f0f0f0', fontSize: '12px' }}>
                <strong>→ {lookupResult.shardId}</strong>
                <div style={{ fontSize: '11px', color: '#555' }}>hash: 0x{lookupResult.hash.toString(16).padStart(8, '0')}</div>
              </div>
            )}
          </Panel>

          {/* Shards Management */}
          <Panel title="Shards">
            {shards.map(s => (
              <div key={s} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '1px solid #e5e5e5' }}>
                <span style={{ fontWeight: 700, fontSize: '12px' }}>{s}</span>
                <span style={{ fontSize: '11px', color: '#555' }}>{keys.filter(k => k.shardId === s).length} keys</span>
                <Button onClick={() => handleRemoveShard(s)} variant="danger" style={{ fontSize: '10px', padding: '2px 6px' }} disabled={shards.length <= 1}>
                  REMOVE
                </Button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '4px', marginTop: '8px' }}>
              <input
                value={newShardId}
                onChange={e => setNewShardId(e.target.value)}
                placeholder="New shard ID..."
                style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px 6px', flex: 1, borderRadius: 0, outline: 'none' }}
              />
              <Button onClick={handleAddShard}>ADD</Button>
            </div>
          </Panel>

          {/* Remap Stats */}
          {lastRemap && (
            <Panel title="Last Remap" accent={lastRemap.consistentMovedCount > lastRemap.naiveMovedCount / 3}>
              <StatRow label="Op" value={lastRemap.operation.toUpperCase()} />
              <StatRow label="Shard" value={lastRemap.shardId} />
              <StatRow label="Keys moved (consistent)" value={lastRemap.consistentMovedCount} />
              <StatRow label="Keys moved (naive mod-N)" value={lastRemap.naiveMovedCount} accent />
              <StatRow label="Total keys" value={lastRemap.totalKeys} />
              <div style={{ marginTop: '8px', fontSize: '11px', color: '#555', padding: '6px', border: '1px solid #e5e5e5', background: '#f8f8f8' }}>
                Consistent: {lastRemap.totalKeys > 0 ? ((lastRemap.consistentMovedCount / lastRemap.totalKeys) * 100).toFixed(1) : '0'}% moved
                <br />
                Naive: {lastRemap.totalKeys > 0 ? ((lastRemap.naiveMovedCount / lastRemap.totalKeys) * 100).toFixed(1) : '0'}% moved
              </div>
            </Panel>
          )}
        </div>
      </Grid>
    </div>
  );
}
