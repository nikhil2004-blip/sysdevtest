import React, { useState, useEffect, useRef } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { RateLimitEvent, RateLimitAdmitEvent, RateLimitRejectEvent } from 'brutalstack-shared';

const API = '/api/ratelimit';
const MAX_STRIP_EVENTS = 60;

interface TickEvent {
  ts: number;
  admitted: boolean;
  tokensRemaining?: number;
}

export default function RateLimiterView() {
  const { events } = useModuleSocket<RateLimitEvent>('ratelimit');
  const [algo, setAlgo] = useState<'tokenBucket' | 'slidingWindow'>('tokenBucket');
  const [ticks, setTicks] = useState<TickEvent[]>([]);
  const [capacity, setCapacity] = useState(10);
  const [refillRate, setRefillRate] = useState(2);
  const [windowMs, setWindowMs] = useState(10000);
  const [limit, setLimit] = useState(10);
  const [currentTokens, setCurrentTokens] = useState(10);
  const animRef = useRef<number>();

  // Refill animation
  useEffect(() => {
    const id = setInterval(() => {
      if (algo === 'tokenBucket') {
        setCurrentTokens(prev => Math.min(capacity, prev + refillRate / 10));
      }
    }, 100);
    return () => clearInterval(id);
  }, [algo, capacity, refillRate]);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];
    if (last.type === 'admit' || last.type === 'reject') {
      const e = last as RateLimitAdmitEvent | RateLimitRejectEvent;
      setTicks(prev => [...prev.slice(-(MAX_STRIP_EVENTS - 1)), {
        ts: e.ts,
        admitted: e.type === 'admit',
        tokensRemaining: e.tokensRemaining,
      }]);
      if (e.tokensRemaining !== undefined) {
        setCurrentTokens(e.tokensRemaining);
      }
    }
  }, [events]);

  async function handleHit() {
    await fetch(`${API}/hit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: 'demo' }),
    });
  }

  async function handleHammer() {
    await fetch(`${API}/hammer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 20, clientId: 'demo' }),
    });
  }

  async function handleConfigure() {
    await fetch(`${API}/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        algo,
        capacity,
        refillRatePerSec: refillRate,
        windowMs,
        limit,
      }),
    });
    setCurrentTokens(capacity);
    setTicks([]);
  }

  const admittedCount = ticks.filter(t => t.admitted).length;
  const rejectedCount = ticks.filter(t => !t.admitted).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Grid cols={3} gap={16}>
        {/* Controls */}
        <Panel title="Algorithm">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button onClick={() => setAlgo('tokenBucket')} variant={algo === 'tokenBucket' ? 'primary' : 'secondary'} style={{ flex: 1, fontSize: '11px' }}>
                TOKEN BUCKET
              </Button>
              <Button onClick={() => setAlgo('slidingWindow')} variant={algo === 'slidingWindow' ? 'primary' : 'secondary'} style={{ flex: 1, fontSize: '11px' }}>
                SLIDING WINDOW
              </Button>
            </div>

            {algo === 'tokenBucket' && (
              <>
                <div>
                  <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Capacity</label>
                  <input type="number" value={capacity} onChange={e => setCapacity(parseInt(e.target.value) || 10)} min={1} max={100}
                    style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', width: '100%', borderRadius: 0, marginTop: '2px' }} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Refill Rate/sec</label>
                  <input type="number" value={refillRate} onChange={e => setRefillRate(parseFloat(e.target.value) || 2)} step={0.5} min={0.1}
                    style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', width: '100%', borderRadius: 0, marginTop: '2px' }} />
                </div>
              </>
            )}

            {algo === 'slidingWindow' && (
              <>
                <div>
                  <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Window (ms)</label>
                  <input type="number" value={windowMs} onChange={e => setWindowMs(parseInt(e.target.value) || 10000)} min={1000}
                    style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', width: '100%', borderRadius: 0, marginTop: '2px' }} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Max Requests</label>
                  <input type="number" value={limit} onChange={e => setLimit(parseInt(e.target.value) || 10)} min={1}
                    style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', width: '100%', borderRadius: 0, marginTop: '2px' }} />
                </div>
              </>
            )}

            <Button onClick={handleConfigure} variant="secondary">APPLY CONFIG</Button>
          </div>
        </Panel>

        {/* Token Bucket Gauge */}
        <Panel title={algo === 'tokenBucket' ? 'Token Bucket' : 'Window Status'}>
          {algo === 'tokenBucket' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#555' }}>TOKENS</div>
              {/* Gauge bar */}
              <div style={{ width: '100%', height: '120px', border: '3px solid #000', background: '#f0f0f0', position: 'relative', overflow: 'hidden' }}>
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, right: 0,
                  height: `${(Math.min(currentTokens, capacity) / capacity) * 100}%`,
                  background: currentTokens >= 1 ? '#000' : '#ff2b2b',
                  transition: 'height 100ms linear',
                }} />
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: '24px', mixBlendMode: 'difference' }}>
                  {currentTokens.toFixed(1)}
                </div>
              </div>
              <div style={{ fontSize: '11px', color: '#555' }}>{currentTokens.toFixed(1)} / {capacity} tokens</div>
              <div style={{ fontSize: '11px', color: '#555' }}>+{refillRate}/sec refill</div>
            </div>
          )}
          {algo === 'slidingWindow' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <StatRow label="Window" value={`${windowMs}ms`} />
              <StatRow label="Limit" value={limit} />
              <StatRow label="Admitted" value={admittedCount} />
              <StatRow label="Rejected" value={rejectedCount} accent={rejectedCount > 0} />
            </div>
          )}
        </Panel>

        {/* Stats */}
        <Panel title="Stats">
          <StatRow label="Total" value={ticks.length} />
          <StatRow label="Admitted" value={admittedCount} />
          <StatRow label="Rejected" value={rejectedCount} accent={rejectedCount > 0} />
          <StatRow label="Admit Rate" value={ticks.length > 0 ? `${((admittedCount / ticks.length) * 100).toFixed(0)}%` : 'N/A'} />
          <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <Button onClick={handleHit}>SEND REQUEST</Button>
            <Button onClick={handleHammer} variant="danger">⚡ HAMMER (20 RPS)</Button>
          </div>
        </Panel>
      </Grid>

      {/* Event Strip Chart */}
      <Panel title="Request Timeline (green=admitted, red=rejected)">
        <div style={{ display: 'flex', gap: '2px', alignItems: 'flex-end', height: '40px', overflowX: 'auto' }}>
          {ticks.length === 0 && <div style={{ color: '#999', fontSize: '12px', alignSelf: 'center' }}>No requests yet. Send some above.</div>}
          {ticks.map((t, i) => (
            <div
              key={i}
              title={`${new Date(t.ts).toISOString().slice(11, 19)} — ${t.admitted ? 'ADMITTED' : 'REJECTED'}${t.tokensRemaining !== undefined ? ` (${t.tokensRemaining.toFixed(1)} tokens)` : ''}`}
              style={{
                width: '10px',
                height: t.admitted ? '100%' : '60%',
                background: t.admitted ? '#000' : '#ff2b2b',
                flexShrink: 0,
                border: '1px solid transparent',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
        <div style={{ display: 'flex', gap: '12px', marginTop: '6px', fontSize: '11px' }}>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#000', marginRight: 4 }} />ADMITTED</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#ff2b2b', marginRight: 4 }} />REJECTED</span>
        </div>
      </Panel>
    </div>
  );
}
