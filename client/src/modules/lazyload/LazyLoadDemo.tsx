import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';

const API = '/api/lazyload';

interface Record {
  id: number;
  name: string;
  value: number;
  tags: string[];
  timestamp: number;
}

interface FetchLog {
  ts: number;
  cursor: number;
  count: number;
  tookMs: number;
  payloadBytes: number;
  mode: 'lazy' | 'eager';
}

export default function LazyLoadDemo() {
  const [mode, setMode] = useState<'lazy' | 'eager'>('lazy');
  const [records, setRecords] = useState<Record[]>([]);
  const [cursor, setCursor] = useState<number | null>(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [fetchLog, setFetchLog] = useState<FetchLog[]>([]);
  const [eagerStats, setEagerStats] = useState<{ tookMs: number; payloadBytes: number; count: number } | null>(null);
  const [total, setTotal] = useState(5000);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const fetchPage = useCallback(async (cur: number) => {
    if (loading) return;
    setLoading(true);
    const start = performance.now();
    const res = await fetch(`${API}/page?cursor=${cur}&mode=lazy`).then(r => r.json());
    const tookMs = performance.now() - start;

    setRecords(prev => [...prev, ...res.records]);
    setCursor(res.cursor);
    setHasMore(res.hasMore);
    setTotal(res.total);
    setFetchLog(prev => [{
      ts: Date.now(),
      cursor: cur,
      count: res.records.length,
      tookMs: res.tookMs ?? tookMs,
      payloadBytes: res.payloadBytes,
      mode: 'lazy',
    }, ...prev.slice(0, 19)]);
    setLoading(false);
  }, [loading]);

  const fetchEager = useCallback(async () => {
    setLoading(true);
    const start = performance.now();
    const res = await fetch(`${API}/page?cursor=0&mode=eager`).then(r => r.json());
    const tookMs = performance.now() - start;
    setRecords(res.records);
    setCursor(null);
    setHasMore(false);
    setEagerStats({ tookMs, payloadBytes: res.payloadBytes, count: res.records.length });
    setFetchLog(prev => [{
      ts: Date.now(),
      cursor: 0,
      count: res.records.length,
      tookMs,
      payloadBytes: res.payloadBytes,
      mode: 'eager',
    }, ...prev.slice(0, 19)]);
    setLoading(false);
  }, []);

  // Intersection observer for lazy mode
  useEffect(() => {
    if (mode !== 'lazy') return;
    observerRef.current?.disconnect();
    if (!sentinelRef.current) return;

    observerRef.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore && !loading && cursor !== null) {
        fetchPage(cursor);
      }
    }, { threshold: 0.1 });

    observerRef.current.observe(sentinelRef.current);
    return () => observerRef.current?.disconnect();
  }, [mode, hasMore, loading, cursor, fetchPage]);

  // Initial lazy load
  useEffect(() => {
    if (mode === 'lazy' && records.length === 0) {
      fetchPage(0);
    }
  }, [mode]);

  function handleModeSwitch(newMode: 'lazy' | 'eager') {
    setMode(newMode);
    setRecords([]);
    setCursor(0);
    setHasMore(true);
    setEagerStats(null);
    if (newMode === 'eager') {
      fetchEager();
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Grid cols={2} gap={16}>
        <Panel title="Controls">
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <Button
              onClick={() => handleModeSwitch('lazy')}
              variant={mode === 'lazy' ? 'primary' : 'secondary'}
            >
              LAZY MODE
            </Button>
            <Button
              onClick={() => handleModeSwitch('eager')}
              variant={mode === 'eager' ? 'primary' : 'secondary'}
            >
              EAGER MODE
            </Button>
          </div>

          <StatRow label="Mode" value={<Badge variant={mode === 'eager' ? 'error' : 'default'}>{mode.toUpperCase()}</Badge>} />
          <StatRow label="Loaded" value={`${records.length} / ${total}`} />
          <StatRow label="Fetches" value={fetchLog.length} />
          {eagerStats && (
            <>
              <StatRow label="Eager Load Time" value={`${eagerStats.tookMs.toFixed(0)}ms`} accent />
              <StatRow label="Eager Payload" value={`${(eagerStats.payloadBytes / 1024).toFixed(1)} KB`} accent />
            </>
          )}
        </Panel>

        <Panel title="Fetch Waterfall">
          <div style={{ maxHeight: '180px', overflowY: 'auto', fontSize: '11px' }}>
            {fetchLog.length === 0 && <div style={{ color: '#999' }}>No fetches yet</div>}
            {fetchLog.map((f, i) => (
              <div key={i} style={{
                display: 'flex', gap: '8px', padding: '3px 0',
                borderBottom: '1px solid #e5e5e5',
              }}>
                <span style={{ color: '#999', minWidth: '80px' }}>{new Date(f.ts).toISOString().slice(11, 19)}</span>
                <Badge variant={f.mode === 'eager' ? 'error' : 'default'} style={{ fontSize: '10px' }}>{f.mode}</Badge>
                <span>cursor={f.cursor}</span>
                <span>+{f.count} items</span>
                <span style={{ marginLeft: 'auto', color: '#555' }}>{f.tookMs.toFixed(1)}ms</span>
                <span style={{ color: '#999' }}>{(f.payloadBytes / 1024).toFixed(1)}KB</span>
              </div>
            ))}
          </div>
        </Panel>
      </Grid>

      {/* Record List */}
      <Panel title={`Records (${records.length} loaded)`}>
        <div style={{ height: '300px', overflowY: 'auto', border: '1px solid #e5e5e5' }}>
          {records.map((r, i) => (
            <div key={r.id} style={{
              display: 'flex', gap: '12px', padding: '5px 8px',
              borderBottom: '1px solid #f0f0f0',
              fontSize: '12px',
              background: i % 2 === 0 ? '#fff' : '#f8f8f8',
              alignItems: 'center',
            }}>
              <span style={{ color: '#999', minWidth: '40px', fontSize: '11px' }}>#{r.id}</span>
              <span style={{ fontWeight: 700, minWidth: '100px' }}>{r.name}</span>
              <span style={{ color: '#555', minWidth: '60px' }}>{r.value.toLocaleString()}</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {r.tags.map(t => (
                  <span key={t} style={{ fontSize: '10px', padding: '1px 4px', border: '1px solid #999', color: '#555' }}>{t}</span>
                ))}
              </div>
            </div>
          ))}

          {/* Intersection sentinel for lazy loading */}
          {mode === 'lazy' && (
            <div ref={sentinelRef} style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#999' }}>
              {loading ? '⟳ LOADING...' : hasMore ? '↓ SCROLL TO LOAD MORE' : '✓ ALL LOADED'}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
