import React, { useState } from 'react';
import BloomLab from './modules/bloom/BloomLab';
import CacheLab from './modules/cache/CacheLab';
import LazyLoadDemo from './modules/lazyload/LazyLoadDemo';
import ShardSimulator from './modules/shard/ShardSimulator';
import RateLimiterView from './modules/ratelimit/RateLimiterView';
import LoadBalancerView from './modules/lb/LoadBalancerView';
import GatewayPipelineView from './modules/gateway/GatewayPipelineView';
import IndexSearchView from './modules/index/IndexSearchView';
import QueueView from './modules/queue/QueueView';

type Module = {
  id: string;
  label: string;
  tag?: string;
  component: React.ComponentType;
};

const MODULES: Module[] = [
  { id: 'bloom', label: 'Bloom Filter', tag: '★ MAIN', component: BloomLab },
  { id: 'cache', label: 'Cache Lab', component: CacheLab },
  { id: 'lazy', label: 'Lazy Loading', component: LazyLoadDemo },
  { id: 'shard', label: 'Sharding', component: ShardSimulator },
  { id: 'ratelimit', label: 'Rate Limiter', component: RateLimiterView },
  { id: 'lb', label: 'Load Balancer', component: LoadBalancerView },
  { id: 'gateway', label: 'API Gateway', component: GatewayPipelineView },
  { id: 'index', label: 'Indexing', component: IndexSearchView },
  { id: 'queue', label: 'Message Queue', component: QueueView },
];

export default function App() {
  const [activeId, setActiveId] = useState('bloom');
  const active = MODULES.find(m => m.id === activeId) ?? MODULES[0];
  const ActiveComponent = active.component;

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden', fontFamily: 'var(--font-mono)' }}>
      {/* ── Sidebar Nav ── */}
      <nav style={{
        width: '200px',
        flexShrink: 0,
        borderRight: '3px solid #000',
        background: '#fff',
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
      }}>
        {/* App Title */}
        <div style={{
          background: '#000',
          color: '#fff',
          padding: '16px 12px',
          fontWeight: 700,
          fontSize: '14px',
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          borderBottom: '3px solid #000',
          lineHeight: 1.3,
        }}>
          BRUTAL<br />STACK
          <div style={{ fontSize: '10px', fontWeight: 400, color: '#999', marginTop: '4px' }}>
            SYS DESIGN SIM
          </div>
        </div>

        {/* Module Nav Items */}
        <div style={{ flex: 1 }}>
          {MODULES.map(m => (
            <button
              key={m.id}
              onClick={() => setActiveId(m.id)}
              style={{
                display: 'block',
                width: '100%',
                padding: '12px',
                textAlign: 'left',
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                fontWeight: activeId === m.id ? 700 : 400,
                background: activeId === m.id ? '#000' : 'transparent',
                color: activeId === m.id ? '#fff' : '#000',
                border: 'none',
                borderBottom: '1px solid #e5e5e5',
                cursor: 'pointer',
                transition: 'none',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
              onMouseEnter={e => {
                if (activeId !== m.id) {
                  (e.currentTarget as HTMLButtonElement).style.background = '#e5e5e5';
                }
              }}
              onMouseLeave={e => {
                if (activeId !== m.id) {
                  (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                }
              }}
            >
              {m.label}
              {m.tag && (
                <span style={{
                  display: 'block',
                  fontSize: '9px',
                  color: activeId === m.id ? '#e5e5e5' : '#ff2b2b',
                  fontWeight: 700,
                  marginTop: '2px',
                }}>
                  {m.tag}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Footer */}
        <div style={{
          borderTop: '1px solid #e5e5e5',
          padding: '8px 12px',
          fontSize: '10px',
          color: '#999',
        }}>
          ALL IN-MEMORY<br />NO EXTERNAL DEPS
        </div>
      </nav>

      {/* ── Main Content ── */}
      <main style={{
        flex: 1,
        overflow: 'auto',
        background: '#f8f8f8',
        display: 'flex',
        flexDirection: 'column',
      }}>
        {/* Top bar */}
        <div style={{
          background: '#fff',
          borderBottom: '3px solid #000',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexShrink: 0,
        }}>
          <span style={{ fontWeight: 700, fontSize: '16px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            {active.label}
          </span>
          {active.tag && (
            <span style={{ fontSize: '10px', fontWeight: 700, color: '#ff2b2b', textTransform: 'uppercase' }}>
              {active.tag}
            </span>
          )}
          <span style={{ marginLeft: 'auto', fontSize: '11px', color: '#999' }}>
            BRUTALSTACK v1.0 — REAL ALGORITHMS, REAL DATA
          </span>
        </div>

        {/* Module Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
          <ActiveComponent />
        </div>
      </main>
    </div>
  );
}
