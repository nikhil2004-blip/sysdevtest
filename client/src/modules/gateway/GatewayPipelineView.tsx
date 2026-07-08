import React, { useState, useEffect } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { GatewayEvent, GatewayStageEvent, GatewayRequestEvent } from 'brutalstack-shared';

const STAGES = ['auth', 'rateLimit', 'route', 'handler'] as const;
type Stage = typeof STAGES[number];

interface RequestTrace {
  requestId: string;
  path: string;
  method: string;
  ts: number;
  stages: Array<{ stage: Stage; pass: boolean; reason?: string; ts: number }>;
  complete: boolean;
}

export default function GatewayPipelineView() {
  const { events } = useModuleSocket<GatewayEvent>('gateway');
  const [traces, setTraces] = useState<RequestTrace[]>([]);
  const [token, setToken] = useState('');
  const [username, setUsername] = useState('demo');
  const [testPath, setTestPath] = useState('/api/bloom/stats');
  const [activeTrace, setActiveTrace] = useState<RequestTrace | null>(null);
  const [routingTable, setRoutingTable] = useState<Array<{ id: string; pathPrefix: string; targetModule: string; description: string }>>([]);

  useEffect(() => {
    fetch('/api/auth/routing-table').then(r => r.json()).then(d => setRoutingTable(d.rules));
  }, []);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];

    if (last.type === 'request') {
      const e = last as GatewayRequestEvent;
      const trace: RequestTrace = {
        requestId: e.requestId,
        path: e.path,
        method: e.method,
        ts: e.ts,
        stages: [],
        complete: false,
      };
      setTraces(prev => [trace, ...prev.slice(0, 19)]);
      setActiveTrace(trace);
    }

    if (last.type === 'stage') {
      const e = last as GatewayStageEvent;
      setTraces(prev => prev.map(t => {
        if (t.requestId !== e.requestId) return t;
        const stages = [...t.stages, { stage: e.stage, pass: e.pass, reason: e.reason, ts: e.ts }];
        const complete = !e.pass || e.stage === 'handler';
        const updated = { ...t, stages, complete };
        setActiveTrace(updated);
        return updated;
      }));
    }
  }, [events]);

  async function handleLogin() {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    }).then(r => r.json());
    setToken(res.token);
  }

  async function handleSendWithAuth() {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    await fetch('/api/gateway/demo', {
      method: 'POST',
      headers,
      body: JSON.stringify({ path: testPath }),
    });
  }

  async function handleSendNoAuth() {
    await fetch('/api/gateway/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: testPath }),
    });
  }

  async function handleSendBadToken() {
    await fetch('/api/gateway/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer invalid.token.here' },
      body: JSON.stringify({}),
    });
  }

  const stageLabels: Record<Stage, string> = {
    auth: 'AUTH',
    rateLimit: 'RATE LIMIT',
    route: 'ROUTE',
    handler: 'HANDLER',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Grid cols={2} gap={16}>
        {/* Pipeline Diagram */}
        <Panel title="Gateway Pipeline">
          {/* Static pipeline flowchart */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0', marginBottom: '16px', overflowX: 'auto' }}>
            {STAGES.map((stage, i) => {
              const stageEvent = activeTrace?.stages.find(s => s.stage === stage);
              const isPassed = stageEvent?.pass;
              const isFailed = stageEvent && !stageEvent.pass;
              const isPending = !stageEvent && activeTrace;

              return (
                <React.Fragment key={stage}>
                  {/* Stage Box */}
                  <div style={{
                    border: '3px solid #000',
                    padding: '8px 12px',
                    textAlign: 'center',
                    minWidth: '90px',
                    background: isFailed ? '#ff2b2b' : isPassed ? '#000' : isPending ? '#e5e5e5' : '#fff',
                    color: (isPassed || isFailed) ? '#fff' : '#000',
                    transition: 'background 80ms linear',
                    boxShadow: isPassed || isFailed ? '4px 4px 0 #000' : '2px 2px 0 #ccc',
                  }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
                      {stageLabels[stage]}
                    </div>
                    <div style={{ fontSize: '10px', marginTop: '2px', color: isPassed ? '#ccc' : isFailed ? '#fff' : '#999' }}>
                      {isFailed ? '✗ FAIL' : isPassed ? '✓ PASS' : '○ WAIT'}
                    </div>
                    {stageEvent?.reason && (
                      <div style={{ fontSize: '9px', marginTop: '2px', maxWidth: '90px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {stageEvent.reason}
                      </div>
                    )}
                  </div>
                  {/* Arrow between stages */}
                  {i < STAGES.length - 1 && (
                    <div style={{
                      flex: '0 0 30px',
                      height: '2px',
                      background: '#000',
                      position: 'relative',
                    }}>
                      <div style={{
                        position: 'absolute',
                        right: '-6px',
                        top: '-5px',
                        width: 0,
                        height: 0,
                        borderTop: '6px solid transparent',
                        borderBottom: '6px solid transparent',
                        borderLeft: '8px solid #000',
                      }} />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {activeTrace && (
            <div style={{ fontSize: '11px', padding: '6px', border: '1px solid #e5e5e5', background: '#f8f8f8' }}>
              <strong>{activeTrace.method} {activeTrace.path}</strong>
              <br />
              {activeTrace.stages.map(s => (
                <div key={s.stage} style={{ color: s.pass ? '#000' : '#ff2b2b' }}>
                  {s.stage}: {s.pass ? '✓' : '✗'} {s.reason ?? ''}
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Controls */}
        <Panel title="Test Requests">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder="username"
                style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', flex: 1, borderRadius: 0, fontSize: '12px' }} />
              <Button onClick={handleLogin} variant="secondary">GET TOKEN</Button>
            </div>

            {token && (
              <div style={{ fontSize: '10px', padding: '4px', border: '1px solid #000', background: '#f0f0f0', wordBreak: 'break-all', maxHeight: '40px', overflow: 'hidden' }}>
                TOKEN: {token.slice(0, 40)}...
              </div>
            )}

            <input value={testPath} onChange={e => setTestPath(e.target.value)}
              placeholder="/api/path"
              style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', width: '100%', borderRadius: 0, fontSize: '12px' }} />

            <Button onClick={handleSendWithAuth} disabled={!token}>
              SEND WITH TOKEN ✓
            </Button>
            <Button onClick={handleSendBadToken} variant="danger">
              SEND BAD TOKEN ✗
            </Button>
            <Button onClick={handleSendNoAuth} variant="secondary">
              SEND NO TOKEN ✗
            </Button>
          </div>
        </Panel>
      </Grid>

      {/* Routing Table */}
      <Panel title="Routing Table (First-Match-Wins)">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: '#000', color: '#fff' }}>
                <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase' }}>Rule</th>
                <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase' }}>Path Prefix</th>
                <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase' }}>Target</th>
                <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase' }}>Description</th>
              </tr>
            </thead>
            <tbody>
              {routingTable.map((rule, i) => (
                <tr key={rule.id} style={{ background: i % 2 === 0 ? '#fff' : '#f8f8f8', borderBottom: '1px solid #e5e5e5' }}>
                  <td style={{ padding: '5px 8px', color: '#999' }}>{rule.id}</td>
                  <td style={{ padding: '5px 8px', fontWeight: 700 }}>{rule.pathPrefix}/*</td>
                  <td style={{ padding: '5px 8px' }}><Badge>{rule.targetModule}</Badge></td>
                  <td style={{ padding: '5px 8px', color: '#555' }}>{rule.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Request History */}
      <Panel title="Request Trace History">
        <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '11px' }}>
          {traces.length === 0 && <div style={{ color: '#999' }}>No requests sent through gateway yet.</div>}
          {traces.map(trace => {
            const lastStage = trace.stages[trace.stages.length - 1];
            const passed = trace.stages.every(s => s.pass);
            const failed = trace.stages.some(s => !s.pass);
            return (
              <div key={trace.requestId} style={{
                display: 'flex', gap: '8px', padding: '3px 0',
                borderBottom: '1px solid #e5e5e5',
                color: failed ? '#ff2b2b' : '#000',
              }}>
                <span style={{ color: '#999', minWidth: '80px' }}>{new Date(trace.ts).toISOString().slice(11, 19)}</span>
                <span style={{ minWidth: '80px' }}>{trace.method}</span>
                <span style={{ flex: 1 }}>{trace.path}</span>
                <Badge variant={failed ? 'error' : passed ? 'default' : 'grey'}>
                  {failed ? `✗ ${lastStage?.stage.toUpperCase()}` : passed ? '✓ PASSED' : '...'}
                </Badge>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
