import React, { useState } from 'react';
import { Panel, Grid, Button, Badge } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { IndexEvent, IndexQueryTraceEvent } from 'brutalstack-shared';

const API = '/api/index';

interface SearchResult {
  docId: number;
  title: string;
  snippet: string;
  score: number;
}

export default function IndexSearchView() {
  const { events } = useModuleSocket<IndexEvent>('index');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'index' | 'scan'>('index');
  const [operator, setOperator] = useState<'AND' | 'OR'>('OR');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [tookMs, setTookMs] = useState<number | null>(null);
  const [tokens, setTokens] = useState<string[]>([]);
  const [postings, setPostings] = useState<Array<{ term: string; docCount: number }>>([]);
  const [indexTookMs, setIndexTookMs] = useState<number | null>(null);
  const [scanTookMs, setScanTookMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSearch(searchMode = mode) {
    if (!query.trim()) return;
    setLoading(true);

    try {
      const url = `${API}/search?q=${encodeURIComponent(query)}&mode=${searchMode}&operator=${operator}`;
      const res = await fetch(url).then(r => r.json());

      setResults(res.results);
      setTookMs(res.tookMs);
      setTokens(res.tokens ?? []);
      setPostings(res.postings ?? []);

      if (searchMode === 'index') setIndexTookMs(res.tookMs);
      else setScanTookMs(res.tookMs);
    } finally {
      setLoading(false);
    }
  }

  async function handleCompare() {
    if (!query.trim()) return;
    setLoading(true);
    const [idxRes, scanRes] = await Promise.all([
      fetch(`${API}/search?q=${encodeURIComponent(query)}&mode=index&operator=${operator}`).then(r => r.json()),
      fetch(`${API}/search?q=${encodeURIComponent(query)}&mode=scan&operator=${operator}`).then(r => r.json()),
    ]);
    setIndexTookMs(idxRes.tookMs);
    setScanTookMs(scanRes.tookMs);
    setResults(idxRes.results);
    setTokens(idxRes.tokens);
    setPostings(idxRes.postings);
    setLoading(false);
  }

  const speedup = indexTookMs !== null && scanTookMs !== null && indexTookMs > 0
    ? (scanTookMs / indexTookMs).toFixed(1)
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Search Controls */}
      <Panel title="Search">
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSearch()}
            placeholder="Search the index (e.g. 'bloom filter hash')..."
            style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', border: '3px solid #000', padding: '8px 12px', flex: 1, borderRadius: 0, outline: 'none' }}
          />
          <Button onClick={() => handleSearch()} style={{ padding: '8px 16px' }}>SEARCH</Button>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <Button onClick={() => setMode('index')} variant={mode === 'index' ? 'primary' : 'secondary'} style={{ fontSize: '11px' }}>INDEX MODE</Button>
            <Button onClick={() => setMode('scan')} variant={mode === 'scan' ? 'primary' : 'secondary'} style={{ fontSize: '11px' }}>SCAN MODE</Button>
          </div>
          <div style={{ display: 'flex', gap: '4px' }}>
            <Button onClick={() => setOperator('OR')} variant={operator === 'OR' ? 'primary' : 'secondary'} style={{ fontSize: '11px' }}>OR</Button>
            <Button onClick={() => setOperator('AND')} variant={operator === 'AND' ? 'primary' : 'secondary'} style={{ fontSize: '11px' }}>AND</Button>
          </div>
          <Button onClick={handleCompare} variant="secondary" style={{ fontSize: '11px' }}>
            COMPARE INDEX vs SCAN
          </Button>
          {loading && <Badge variant="grey">SEARCHING...</Badge>}
        </div>
      </Panel>

      <Grid cols={3} gap={16}>
        {/* Tokens */}
        <Panel title="Query Tokens">
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {tokens.length === 0 && <div style={{ color: '#999', fontSize: '12px' }}>Enter a query to see tokens</div>}
            {tokens.map(t => <Badge key={t}>{t}</Badge>)}
          </div>
        </Panel>

        {/* Postings */}
        <Panel title="Postings Lists">
          <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
            {postings.length === 0 && <div style={{ color: '#999', fontSize: '12px' }}>No postings retrieved</div>}
            {postings.map(p => (
              <div key={p.term} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #e5e5e5', fontSize: '12px' }}>
                <span style={{ fontWeight: 700 }}>{p.term}</span>
                <span style={{ color: '#555' }}>{p.docCount} docs</span>
              </div>
            ))}
          </div>
        </Panel>

        {/* Timing Comparison */}
        <Panel title="Latency Comparison" accent={scanTookMs !== null && indexTookMs !== null && scanTookMs < indexTookMs}>
          {tookMs !== null && (
            <>
              {indexTookMs !== null && (
                <div style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700, marginBottom: '4px' }}>Index Lookup</div>
                  <div style={{ fontSize: '20px', fontWeight: 700 }}>{indexTookMs.toFixed(3)}ms</div>
                  <div style={{ height: '4px', background: '#000', width: `${Math.min(100, indexTookMs * 10)}%`, marginTop: '4px' }} />
                </div>
              )}
              {scanTookMs !== null && (
                <div style={{ marginBottom: '8px' }}>
                  <div style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 700, color: '#ff2b2b', marginBottom: '4px' }}>Linear Scan</div>
                  <div style={{ fontSize: '20px', fontWeight: 700, color: '#ff2b2b' }}>{scanTookMs.toFixed(3)}ms</div>
                  <div style={{ height: '4px', background: '#ff2b2b', width: `${Math.min(100, scanTookMs * 10)}%`, marginTop: '4px' }} />
                </div>
              )}
              {speedup && (
                <div style={{ padding: '6px', border: '2px solid #000', background: '#f0f0f0', fontSize: '12px', textAlign: 'center' }}>
                  Index is <strong>{speedup}×</strong> faster
                  <div style={{ fontSize: '10px', color: '#555' }}>({results.length} results)</div>
                </div>
              )}
            </>
          )}
          {tookMs === null && <div style={{ color: '#999', fontSize: '12px' }}>Search to see timing</div>}
        </Panel>
      </Grid>

      {/* Results */}
      <Panel title={`Results (${results.length})`}>
        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {results.length === 0 && <div style={{ color: '#999', fontSize: '12px' }}>No results</div>}
          {results.map((r, i) => (
            <div key={r.docId} style={{
              padding: '8px',
              borderBottom: '1px solid #e5e5e5',
              background: i % 2 === 0 ? '#fff' : '#f8f8f8',
            }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontWeight: 700, fontSize: '13px' }}>{r.title}</span>
                <span style={{ marginLeft: 'auto', fontSize: '11px', padding: '2px 6px', border: '1px solid #000', fontFamily: 'var(--font-mono)' }}>
                  score: {r.score}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#555' }}>{r.snippet}</div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
