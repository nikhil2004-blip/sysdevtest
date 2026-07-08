import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Panel, Grid, Badge, Button, Cell, StatRow, Section } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { BloomEvent, BloomBitSetEvent, BloomCheckTraceEvent, BloomStatsEvent } from 'brutalstack-shared';

const API = '/api/bloom';

interface BitState {
  isSet: boolean;
  flashHash?: string;    // currently flashing hash name
  flashTimeout?: ReturnType<typeof setTimeout>;
}

export default function BloomLab() {
  const { events, connected } = useModuleSocket<BloomEvent>('bloom');

  const [m, setM] = useState(256);
  const [k, setK] = useState(3);
  const [n, setN] = useState(0);
  const [bits, setBits] = useState<boolean[]>(Array(256).fill(false));
  const [stats, setStats] = useState<BloomStatsEvent | null>(null);

  // Flashing bits
  const [flashMap, setFlashMap] = useState<Map<number, string>>(new Map());
  const [checkTrace, setCheckTrace] = useState<BloomCheckTraceEvent | null>(null);

  // Input state
  const [insertKey, setInsertKey] = useState('');
  const [checkKey, setCheckKey] = useState('');
  const [checkResult, setCheckResult] = useState<string | null>(null);

  // Optimal calculator
  const [optN, setOptN] = useState(1000);
  const [optFp, setOptFp] = useState(0.01);
  const [optResult, setOptResult] = useState<{ m: number; k: number } | null>(null);

  // Comparison mode
  const [bitsB, setBitsB] = useState<boolean[]>(Array(512).fill(false));
  const [statsB, setStatsB] = useState<{ m: number; k: number; n: number; theoreticalFp: number } | null>(null);
  const [insertKeyB, setInsertKeyB] = useState('');

  // URL use-case demo
  const [urlInput, setUrlInput] = useState('');
  const [urlResult, setUrlResult] = useState<{ alreadyCrawled: boolean; url: string } | null>(null);
  const [crawledUrls, setCrawledUrls] = useState<string[]>([]);

  // History log
  const [log, setLog] = useState<Array<{ ts: number; action: string; key: string; result: string }>>([]);

  // Load initial state
  useEffect(() => {
    fetch(`${API}/bits`).then(r => r.json()).then(d => {
      setBits(d.bits);
      setM(d.m);
    });
    fetch(`${API}/stats`).then(r => r.json()).then(d => {
      setStats({ type: 'stats', ...d });
      setN(d.n);
      setK(d.k);
      setM(d.m);
    });
    fetch(`${API}/bits-b`).then(r => r.json()).then(d => setBitsB(d.bits));
    fetch(`${API}/stats-b`).then(r => r.json()).then(d => setStatsB(d));
  }, []);

  // Handle WS events
  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];

    if (last.type === 'bitSet') {
      const e = last as BloomBitSetEvent;
      setBits(prev => {
        const next = [...prev];
        e.indices.forEach(i => { next[i] = true; });
        return next;
      });
      setN(prev => prev + 1);
      // Flash the set bits
      setFlashMap(prev => {
        const next = new Map(prev);
        e.indices.forEach((i, hi) => {
          next.set(i, e.hashFns[hi] ?? 'h');
        });
        return next;
      });
      setTimeout(() => {
        setFlashMap(prev => {
          const next = new Map(prev);
          e.indices.forEach(i => next.delete(i));
          return next;
        });
      }, 1200);

      addLog('INSERT', e.key, e.alreadySet.every(b => b) ? 'already in set' : 'inserted');
    }

    if (last.type === 'checkTrace') {
      const e = last as BloomCheckTraceEvent;
      setCheckTrace(e);
      setCheckResult(e.possiblyPresent ? '✓ POSSIBLY PRESENT' : '✗ DEFINITELY ABSENT');
      addLog('CHECK', e.key, e.possiblyPresent ? 'possibly present' : 'definitely absent');
    }

    if (last.type === 'stats') {
      setStats(last as BloomStatsEvent);
    }
  }, [events]);

  function addLog(action: string, key: string, result: string) {
    setLog(prev => [{ ts: Date.now(), action, key, result }, ...prev.slice(0, 49)]);
  }

  async function handleInsert() {
    if (!insertKey.trim()) return;
    await fetch(`${API}/insert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: insertKey }),
    });
    setInsertKey('');
  }

  async function handleCheck() {
    if (!checkKey.trim()) return;
    await fetch(`${API}/check?key=${encodeURIComponent(checkKey)}`);
    setCheckKey('');
  }

  async function handleConfigure() {
    const { m: newM, k: newK } = await fetch(`${API}/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ m, k }),
    }).then(r => r.json());
    setBits(Array(newM).fill(false));
    setN(0);
    setM(newM);
    setK(newK);
    setFlashMap(new Map());
    setCheckTrace(null);
    setCheckResult(null);
  }

  async function handleComputeOptimal() {
    const res = await fetch(`${API}/optimal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ n: optN, targetFpRate: optFp }),
    }).then(r => r.json());
    setOptResult(res);
  }

  async function handleApplyOptimal() {
    if (!optResult) return;
    await fetch(`${API}/configure`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ m: optResult.m, k: optResult.k }),
    });
    setM(optResult.m);
    setK(optResult.k);
    setBits(Array(optResult.m).fill(false));
    setN(0);
    setFlashMap(new Map());
  }

  async function handleInsertB() {
    if (!insertKeyB.trim()) return;
    await fetch(`${API}/insert-b`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: insertKeyB }),
    });
    const bRes = await fetch(`${API}/bits-b`).then(r => r.json());
    setBitsB(bRes.bits);
    const sRes = await fetch(`${API}/stats-b`).then(r => r.json());
    setStatsB(sRes);
    setInsertKeyB('');
  }

  async function handleUrlCheck() {
    if (!urlInput.trim()) return;
    const res = await fetch(`${API}/url-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlInput }),
    }).then(r => r.json());
    setUrlResult({ alreadyCrawled: res.alreadyCrawled, url: urlInput });
  }

  async function handleUrlInsert() {
    if (!urlInput.trim()) return;
    await fetch(`${API}/url-insert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlInput }),
    });
    setCrawledUrls(prev => [...prev, urlInput]);
    setUrlResult({ alreadyCrawled: true, url: urlInput });
    setUrlInput('');
  }

  // Render bit grid
  const CELL_SIZE = Math.max(8, Math.min(14, Math.floor(600 / Math.ceil(Math.sqrt(m)))));
  const COLS = Math.ceil(Math.sqrt(m));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Connection Status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
        <span style={{ width: 8, height: 8, borderRadius: 0, background: connected ? '#000' : '#ff2b2b', display: 'inline-block', border: '1px solid #000' }} />
        <span>{connected ? 'LIVE' : 'DISCONNECTED'}</span>
        <span style={{ color: '#999', marginLeft: 'auto' }}>
          n={n} | m={m} | k={k}
        </span>
      </div>

      <Grid cols={3} gap={16}>
        {/* ── Bit Array Visualization ── */}
        <Panel title="Bit Array" style={{ gridColumn: '1 / 3' }}>
          <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '280px' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${COLS}, ${CELL_SIZE}px)`,
              gap: '1px',
            }}>
              {bits.map((isSet, i) => {
                const flashHash = flashMap.get(i);
                const isChecked = checkTrace?.bits?.find(b => b.index === i);
                return (
                  <Cell
                    key={i}
                    size={CELL_SIZE}
                    active={isSet && !flashHash && !isChecked}
                    highlight={!!flashHash}
                    error={isChecked && !isChecked.isSet}
                    style={{
                      background: flashHash
                        ? '#000'
                        : isChecked
                        ? isChecked.isSet ? '#000' : '#ff2b2b'
                        : isSet ? '#000' : '#fff',
                      border: '1px solid #ccc',
                      transition: 'background 80ms linear',
                    }}
                    title={`bit[${i}]=${isSet ? 1 : 0}${flashHash ? ` (${flashHash})` : ''}`}
                  />
                );
              })}
            </div>
          </div>
          <div style={{ marginTop: '8px', display: 'flex', gap: '12px', fontSize: '11px' }}>
            <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#000', border: '1px solid #000', marginRight: 4 }} />SET</span>
            <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fff', border: '1px solid #000', marginRight: 4 }} />0</span>
            <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#ff2b2b', border: '1px solid #000', marginRight: 4 }} />MISS-BIT</span>
            <span style={{ marginLeft: 'auto', color: '#999' }}>
              {bits.filter(Boolean).length}/{m} bits set
            </span>
          </div>
        </Panel>

        {/* ── Stats Panel ── */}
        <Panel title="Filter Stats">
          {stats && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <StatRow label="Items (n)" value={stats.n} />
              <StatRow label="Bits (m)" value={stats.m} />
              <StatRow label="Hash Fns (k)" value={stats.k} />
              <StatRow label="Fill Ratio" value={`${(stats.fillRatio * 100).toFixed(1)}%`} />
              <StatRow label="Theoretical FP" value={`${(stats.theoreticalFp * 100).toFixed(3)}%`} />
              <StatRow label="Empirical FP" value={`${(stats.empiricalFp * 100).toFixed(3)}%`} />
            </div>
          )}
          {!stats && <div style={{ color: '#999', fontSize: '12px' }}>Loading stats...</div>}

          {/* FP Formula display */}
          <div style={{ marginTop: '12px', padding: '8px', background: '#f0f0f0', border: '1px solid #000', fontSize: '11px' }}>
            <div style={{ fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>Formula</div>
            <div style={{ fontFamily: 'monospace' }}>FP = (1 - e^(-k·n/m))^k</div>
          </div>
        </Panel>
      </Grid>

      <Grid cols={3} gap={16}>
        {/* ── Insert Panel ── */}
        <Panel title="Insert Key">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              value={insertKey}
              onChange={e => setInsertKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleInsert()}
              placeholder="Enter key to insert..."
              style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '6px 8px', outline: 'none', borderRadius: 0, width: '100%' }}
            />
            <Button onClick={handleInsert} disabled={!insertKey.trim()}>INSERT</Button>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['alice', 'bloom', 'hash', 'system', 'design'].map(k => (
                <button key={k} onClick={() => { setInsertKey(k); }}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', padding: '2px 6px', border: '1px solid #000', cursor: 'pointer', background: '#f0f0f0', borderRadius: 0 }}>
                  {k}
                </button>
              ))}
            </div>
          </div>
        </Panel>

        {/* ── Check Panel ── */}
        <Panel title="Check Membership" accent={checkResult?.includes('ABSENT')}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <input
              value={checkKey}
              onChange={e => setCheckKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCheck()}
              placeholder="Key to check..."
              style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '6px 8px', outline: 'none', borderRadius: 0, width: '100%' }}
            />
            <Button onClick={handleCheck} disabled={!checkKey.trim()} variant="secondary">CHECK</Button>

            {checkResult && (
              <div style={{
                padding: '8px',
                border: '2px solid #000',
                background: checkResult.includes('ABSENT') ? '#ff2b2b' : '#000',
                color: '#fff',
                fontWeight: 700,
                fontSize: '13px',
                textAlign: 'center',
              }}>
                {checkResult}
              </div>
            )}

            {/* Check trace bits */}
            {checkTrace && (
              <div style={{ fontSize: '11px' }}>
                <div style={{ fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>Bit Trace:</div>
                {checkTrace.bits.map((b, i) => (
                  <div key={i} style={{
                    display: 'flex', gap: '6px', alignItems: 'center',
                    padding: '2px 0', borderBottom: '1px solid #e5e5e5',
                  }}>
                    <span style={{ color: '#999', minWidth: '50px' }}>{b.hashFn}</span>
                    <span>→ bit[{b.index}]</span>
                    <span style={{ marginLeft: 'auto', fontWeight: 700, color: b.isSet ? '#000' : '#ff2b2b' }}>
                      {b.isSet ? '1 ✓' : '0 ✗'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

        {/* ── Configure Panel ── */}
        <Panel title="Configure Filter">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Bits (m)</label>
              <input
                type="number"
                value={m}
                onChange={e => setM(parseInt(e.target.value) || 256)}
                min={64} max={2048}
                style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '4px 8px', width: '100%', borderRadius: 0, marginTop: '2px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Hash Fns (k)</label>
              <input
                type="number"
                value={k}
                onChange={e => setK(parseInt(e.target.value) || 3)}
                min={1} max={10}
                style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '4px 8px', width: '100%', borderRadius: 0, marginTop: '2px' }}
              />
            </div>
            <Button onClick={handleConfigure} variant="danger">RESET + APPLY</Button>
          </div>
        </Panel>
      </Grid>

      <Grid cols={2} gap={16}>
        {/* ── Optimal Calculator ── */}
        <Panel title="Optimal k/m Calculator">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Expected items (n)</label>
                <input
                  type="number"
                  value={optN}
                  onChange={e => setOptN(parseInt(e.target.value) || 1000)}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '4px 8px', width: '100%', borderRadius: 0, marginTop: '2px' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700 }}>Target FP Rate</label>
                <input
                  type="number"
                  step="0.001"
                  value={optFp}
                  onChange={e => setOptFp(parseFloat(e.target.value) || 0.01)}
                  min={0.001} max={0.5}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', border: '2px solid #000', padding: '4px 8px', width: '100%', borderRadius: 0, marginTop: '2px' }}
                />
              </div>
            </div>
            <Button onClick={handleComputeOptimal} variant="secondary">COMPUTE OPTIMAL</Button>

            {optResult && (
              <div style={{ padding: '8px', border: '2px solid #000', background: '#f0f0f0' }}>
                <div style={{ fontWeight: 700, textTransform: 'uppercase', fontSize: '11px', marginBottom: '4px' }}>Result:</div>
                <div style={{ fontSize: '13px' }}>m = <strong>{optResult.m}</strong> bits</div>
                <div style={{ fontSize: '13px' }}>k = <strong>{optResult.k}</strong> hash functions</div>
                <div style={{ fontSize: '11px', color: '#555', marginTop: '4px' }}>
                  m = ceil(-(n·ln(p)) / ln²(2))<br />
                  k = round((m/n)·ln(2))
                </div>
                <Button onClick={handleApplyOptimal} style={{ marginTop: '8px', width: '100%' }}>APPLY TO FILTER A</Button>
              </div>
            )}
          </div>
        </Panel>

        {/* ── URL Crawler Demo ── */}
        <Panel title="Use-Case: URL Already Crawled?">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '11px', color: '#555' }}>
              A URL frontier backed by the Bloom Filter.
              Check if a URL was already crawled before adding to queue.
            </div>
            <input
              value={urlInput}
              onChange={e => setUrlInput(e.target.value)}
              placeholder="https://example.com/page"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '6px 8px', outline: 'none', borderRadius: 0, width: '100%' }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button onClick={handleUrlCheck} variant="secondary" style={{ flex: 1 }}>CHECK</Button>
              <Button onClick={handleUrlInsert} style={{ flex: 1 }}>MARK CRAWLED</Button>
            </div>

            {urlResult && (
              <div style={{
                padding: '8px',
                border: '2px solid #000',
                background: urlResult.alreadyCrawled ? '#000' : '#f0f0f0',
                color: urlResult.alreadyCrawled ? '#fff' : '#000',
                fontWeight: 700,
                fontSize: '12px',
              }}>
                {urlResult.alreadyCrawled ? '✓ ALREADY CRAWLED — SKIP' : '→ NEW URL — ADD TO QUEUE'}
              </div>
            )}

            <div style={{ maxHeight: '80px', overflowY: 'auto', fontSize: '11px' }}>
              {crawledUrls.map((u, i) => (
                <div key={i} style={{ borderBottom: '1px solid #e5e5e5', padding: '2px 0', color: '#555' }}>✓ {u}</div>
              ))}
            </div>
          </div>
        </Panel>
      </Grid>

      {/* ── Comparison Mode ── */}
      <Grid cols={2} gap={16}>
        <Panel title="Filter A (active)">
          <div style={{ fontSize: '11px', color: '#555', marginBottom: '8px' }}>
            m={m} | k={k} | n={n} | FP≈{stats ? (stats.theoreticalFp * 100).toFixed(3) : '...'}%
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '120px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(32, m)}, 10px)`, gap: '1px' }}>
              {bits.slice(0, Math.min(256, m)).map((b, i) => (
                <div key={i} style={{ width: 10, height: 10, background: b ? '#000' : '#e5e5e5', border: '1px solid #ccc' }} />
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Filter B (comparison)">
          <div style={{ fontSize: '11px', color: '#555', marginBottom: '8px' }}>
            m={statsB?.m ?? 512} | k={statsB?.k ?? 5} | n={statsB?.n ?? 0} | FP≈{statsB ? (statsB.theoreticalFp * 100).toFixed(3) : '0.000'}%
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <input
              value={insertKeyB}
              onChange={e => setInsertKeyB(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleInsertB()}
              placeholder="Insert into B..."
              style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', border: '2px solid #000', padding: '4px', flex: 1, borderRadius: 0 }}
            />
            <Button onClick={handleInsertB} style={{ fontSize: '11px', padding: '4px 8px' }}>ADD</Button>
          </div>
          <div style={{ overflowX: 'auto', maxHeight: '80px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(32, bitsB.length)}, 10px)`, gap: '1px' }}>
              {bitsB.slice(0, 256).map((b, i) => (
                <div key={i} style={{ width: 10, height: 10, background: b ? '#000' : '#e5e5e5', border: '1px solid #ccc' }} />
              ))}
            </div>
          </div>
        </Panel>
      </Grid>

      {/* ── Event Log ── */}
      <Panel title="Operation Log">
        <div style={{ maxHeight: '150px', overflowY: 'auto', fontSize: '11px' }}>
          {log.length === 0 && <div style={{ color: '#999' }}>No operations yet. Insert or check a key above.</div>}
          {log.map((entry, i) => (
            <div key={i} style={{
              display: 'flex', gap: '8px', padding: '3px 0',
              borderBottom: '1px solid #e5e5e5',
              color: entry.result.includes('absent') ? '#ff2b2b' : '#000',
            }}>
              <span style={{ color: '#999', minWidth: '80px' }}>
                {new Date(entry.ts).toISOString().slice(11, 19)}
              </span>
              <Badge variant={entry.action === 'INSERT' ? 'default' : 'grey'}>{entry.action}</Badge>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.key}</span>
              <span style={{ color: entry.result.includes('absent') ? '#ff2b2b' : '#555' }}>{entry.result}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
