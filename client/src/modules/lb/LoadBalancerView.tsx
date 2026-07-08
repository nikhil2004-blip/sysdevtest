import React, { useState, useEffect } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { LBEvent, LBDispatchEvent, LBCompleteEvent, LBHealthChangeEvent, LBStateEvent } from 'brutalstack-shared';

const API = '/api/lb';

interface Worker {
  id: string;
  healthy: boolean;
  inFlight: number;
  totalRequests: number;
  weight: number;
}

interface DispatchRecord {
  requestId: string;
  workerId: string;
  ts: number;
  latencyMs?: number;
  done: boolean;
}

export default function LoadBalancerView() {
  const { events } = useModuleSocket<LBEvent>('lb');
  const [workers, setWorkers] = useState<Worker[]>([
    { id: 'w1', healthy: true, inFlight: 0, totalRequests: 0, weight: 1 },
    { id: 'w2', healthy: true, inFlight: 0, totalRequests: 0, weight: 1 },
    { id: 'w3', healthy: true, inFlight: 0, totalRequests: 0, weight: 1 },
    { id: 'w4', healthy: true, inFlight: 0, totalRequests: 0, weight: 1 },
  ]);
  const [strategy, setStrategy] = useState<'roundRobin' | 'weightedRoundRobin' | 'leastConnections'>('roundRobin');
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [flashWorker, setFlashWorker] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API}/state`).then(r => r.json()).then(d => {
      if (d.workers) setWorkers(d.workers);
      if (d.strategy) setStrategy(d.strategy);
    });
  }, []);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];

    if (last.type === 'state') {
      const e = last as LBStateEvent;
      setWorkers(e.workers);
    }
    if (last.type === 'dispatch') {
      const e = last as LBDispatchEvent;
      setFlashWorker(e.workerId);
      setTimeout(() => setFlashWorker(null), 300);
      setDispatches(prev => [...prev.slice(-29), {
        requestId: e.requestId,
        workerId: e.workerId,
        ts: Date.now(),
        done: false,
      }]);
    }
    if (last.type === 'complete') {
      const e = last as LBCompleteEvent;
      setDispatches(prev => prev.map(d =>
        d.requestId === e.requestId ? { ...d, done: true, latencyMs: e.latencyMs } : d
      ));
    }
    if (last.type === 'healthChange') {
      const e = last as LBHealthChangeEvent;
      setWorkers(prev => prev.map(w => w.id === e.workerId ? { ...w, healthy: e.healthy } : w));
    }
  }, [events]);

  async function handleRequest() {
    await fetch(`${API}/request`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  }

  async function handleBurst() {
    await fetch(`${API}/burst`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 15 }),
    });
  }

  async function handleKill(workerId: string) {
    await fetch(`${API}/killWorker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId }),
    });
  }

  async function handleRevive(workerId: string) {
    await fetch(`${API}/reviveWorker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId }),
    });
  }

  async function handleStrategy(s: string) {
    setStrategy(s as typeof strategy);
    await fetch(`${API}/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy: s }),
    });
  }

  async function handleSetWeight(workerId: string, weight: number) {
    await fetch(`${API}/setWeight`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId, weight }),
    });
    setWorkers(prev => prev.map(w => w.id === workerId ? { ...w, weight } : w));
  }

  const totalReqs = workers.reduce((s, w) => s + w.totalRequests, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Strategy Selector */}
      <Panel title="Strategy">
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['roundRobin', 'weightedRoundRobin', 'leastConnections'] as const).map(s => (
            <Button key={s} onClick={() => handleStrategy(s)}
              variant={strategy === s ? 'primary' : 'secondary'}
              style={{ fontSize: '11px' }}
            >
              {s === 'roundRobin' ? 'ROUND ROBIN' : s === 'weightedRoundRobin' ? 'WEIGHTED RR' : 'LEAST CONN'}
            </Button>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            <Button onClick={handleRequest}>SEND REQUEST</Button>
            <Button onClick={handleBurst} variant="danger">⚡ BURST 15</Button>
          </div>
        </div>
      </Panel>

      {/* Worker Grid */}
      <Grid cols={4} gap={12}>
        {workers.map(w => {
          const isFlashing = flashWorker === w.id;
          return (
            <Panel key={w.id} title={w.id.toUpperCase()} accent={!w.healthy}>
              <div style={{
                background: isFlashing ? '#000' : !w.healthy ? '#ff2b2b' : '#f8f8f8',
                color: (isFlashing || !w.healthy) ? '#fff' : '#000',
                padding: '16px',
                textAlign: 'center',
                border: '2px solid #000',
                transition: 'background 80ms linear',
                marginBottom: '8px',
              }}>
                <div style={{ fontSize: '24px', fontWeight: 700 }}>{w.inFlight}</div>
                <div style={{ fontSize: '11px', textTransform: 'uppercase', marginTop: '2px' }}>in-flight</div>
                <div style={{ fontSize: '11px', color: isFlashing ? '#ccc' : '#555', marginTop: '4px' }}>
                  {w.totalRequests} total
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px', fontSize: '11px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span>Status:</span>
                  <Badge variant={w.healthy ? 'default' : 'error'}>{w.healthy ? 'HEALTHY' : 'DOWN'}</Badge>
                </div>
                {strategy === 'weightedRoundRobin' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span>Weight:</span>
                    <select value={w.weight} onChange={e => handleSetWeight(w.id, parseInt(e.target.value))}
                      style={{ fontFamily: 'var(--font-mono)', border: '1px solid #000', borderRadius: 0, padding: '2px' }}>
                      {[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {w.healthy ? (
                <Button onClick={() => handleKill(w.id)} variant="danger" style={{ width: '100%', fontSize: '11px' }}>KILL</Button>
              ) : (
                <Button onClick={() => handleRevive(w.id)} style={{ width: '100%', fontSize: '11px' }}>REVIVE</Button>
              )}
            </Panel>
          );
        })}
      </Grid>

      {/* Dispatch Log */}
      <Panel title="Dispatch Log">
        <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '11px' }}>
          {dispatches.length === 0 && <div style={{ color: '#999' }}>No requests dispatched yet.</div>}
          {[...dispatches].reverse().map((d, i) => (
            <div key={d.requestId} style={{
              display: 'flex', gap: '8px', padding: '3px 0',
              borderBottom: '1px solid #e5e5e5',
            }}>
              <span style={{ color: '#999' }}>{d.requestId}</span>
              <span>→ <strong>{d.workerId}</strong></span>
              {d.done ? (
                <Badge variant="default" style={{ marginLeft: 'auto', fontSize: '10px' }}>
                  {d.latencyMs?.toFixed(0)}ms ✓
                </Badge>
              ) : (
                <Badge variant="grey" style={{ marginLeft: 'auto', fontSize: '10px' }}>IN FLIGHT...</Badge>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
