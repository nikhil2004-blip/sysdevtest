import React, { useState, useEffect, useRef } from 'react';
import { Panel, Grid, Button, Badge, StatRow } from '../../design/primitives';
import { useModuleSocket } from '../../ws/useModuleSocket';
import type { QueueEvent, QueuePublishEvent, QueueConsumeEvent, QueueAckEvent, QueueStateEvent } from 'brutalstack-shared';

const API = '/api/queue';

interface TopicState {
  name: string;
  logLength: number;
  consumerGroups: Array<{ groupId: string; offset: number; lag: number }>;
}

interface LogEntry {
  offset: number;
  payload: unknown;
  ts: number;
  consumed?: boolean;
}

export default function QueueView() {
  const { events, send, connected } = useModuleSocket<QueueEvent>('queue');
  const [topics, setTopics] = useState<TopicState[]>([]);
  const [selectedTopic, setSelectedTopic] = useState('events');
  const [logEntries, setLogEntries] = useState<Map<number, LogEntry>>(new Map());
  const [groupOffsets, setGroupOffsets] = useState<Map<string, number>>(new Map());
  const [publishPayload, setPublishPayload] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [groupId, setGroupId] = useState('group-A');
  const [slowMode, setSlowMode] = useState(false);
  const slowModeRef = useRef(slowMode);
  slowModeRef.current = slowMode;

  useEffect(() => {
    fetch(`${API}/state`).then(r => r.json()).then(d => {
      if (d.topics) setTopics(d.topics);
    });
  }, []);

  // Subscribe to queue WS for consume events
  useEffect(() => {
    if (!connected) return;
    send({ type: 'subscribe', topic: selectedTopic, groupId });
  }, [connected, selectedTopic, groupId, send]);

  useEffect(() => {
    if (events.length === 0) return;
    const last = events[events.length - 1];

    if (last.type === 'state') {
      const e = last as QueueStateEvent;
      setTopics(e.topics);
    }

    if (last.type === 'publish') {
      const e = last as QueuePublishEvent;
      if (e.topic === selectedTopic) {
        setLogEntries(prev => {
          const next = new Map(prev);
          next.set(e.offset, { offset: e.offset, payload: e.payload, ts: e.ts });
          return next;
        });
      }
    }

    if (last.type === 'consume') {
      const e = last as QueueConsumeEvent;
      if (e.topic === selectedTopic && e.groupId === groupId) {
        // Simulate slow consumer
        const delay = slowModeRef.current ? 1500 : 100;
        setTimeout(() => {
          setLogEntries(prev => {
            const next = new Map(prev);
            const entry = next.get(e.offset);
            if (entry) next.set(e.offset, { ...entry, consumed: true });
            return next;
          });
          // Send ack
          send({ type: 'ack', topic: e.topic, groupId: e.groupId, offset: e.offset });
          setGroupOffsets(prev => new Map(prev).set(e.groupId, e.offset + 1));
        }, delay);
      }
    }

    if (last.type === 'ack') {
      const e = last as QueueAckEvent;
      setGroupOffsets(prev => new Map(prev).set(e.groupId, e.offset + 1));
    }
  }, [events, selectedTopic, groupId, send]);

  async function handlePublish() {
    const payload = publishPayload || `msg_${Date.now()}`;
    await fetch(`${API}/${selectedTopic}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload }),
    });
    setPublishPayload('');
  }

  async function handleBurst() {
    await fetch(`${API}/${selectedTopic}/burst`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 10, intervalMs: 200 }),
    });
  }

  async function handleCreateTopic() {
    if (!newTopic.trim()) return;
    await fetch(`${API}/create-topic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newTopic }),
    });
    setNewTopic('');
  }

  const currentTopic = topics.find(t => t.name === selectedTopic);
  const sortedEntries = [...logEntries.values()].sort((a, b) => a.offset - b.offset);
  const myOffset = groupOffsets.get(groupId) ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Grid cols={3} gap={16}>
        {/* Topic selector */}
        <Panel title="Topics">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px' }}>
            {topics.map(t => (
              <button key={t.name} onClick={() => { setSelectedTopic(t.name); setLogEntries(new Map()); }}
                style={{
                  fontFamily: 'var(--font-mono)', fontSize: '12px', padding: '6px 8px',
                  background: selectedTopic === t.name ? '#000' : '#fff',
                  color: selectedTopic === t.name ? '#fff' : '#000',
                  border: '2px solid #000', cursor: 'pointer', textAlign: 'left',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                <span style={{ fontWeight: 700 }}>{t.name}</span>
                <Badge variant={t.logLength > 0 ? 'default' : 'grey'} style={{ fontSize: '10px' }}>{t.logLength}</Badge>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '4px' }}>
            <input value={newTopic} onChange={e => setNewTopic(e.target.value)} placeholder="New topic..."
              style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', flex: 1, borderRadius: 0, fontSize: '12px' }} />
            <Button onClick={handleCreateTopic} style={{ fontSize: '11px', padding: '4px 8px' }}>+</Button>
          </div>
        </Panel>

        {/* Producer */}
        <Panel title="Producer">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '11px', color: '#555', textTransform: 'uppercase', fontWeight: 700 }}>Topic: {selectedTopic}</div>
            <input value={publishPayload} onChange={e => setPublishPayload(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handlePublish()}
              placeholder="Message payload..."
              style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '6px 8px', width: '100%', borderRadius: 0, fontSize: '12px', outline: 'none' }} />
            <Button onClick={handlePublish}>PUBLISH</Button>
            <Button onClick={handleBurst} variant="danger">⚡ BURST (10 msgs)</Button>
          </div>
        </Panel>

        {/* Consumer */}
        <Panel title="Consumer" accent={slowMode}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '4px' }}>
              <input value={groupId} onChange={e => setGroupId(e.target.value)}
                placeholder="consumer-group"
                style={{ fontFamily: 'var(--font-mono)', border: '2px solid #000', padding: '4px', flex: 1, borderRadius: 0, fontSize: '12px' }} />
            </div>

            <StatRow label="My Offset" value={myOffset} />
            {currentTopic && (
              <>
                <StatRow label="Log Length" value={currentTopic.logLength} />
                <StatRow label="Lag" value={Math.max(0, currentTopic.logLength - myOffset)} accent={currentTopic.logLength - myOffset > 5} />
              </>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px', border: '2px solid #000', background: slowMode ? '#ff2b2b' : '#f0f0f0' }}>
              <input type="checkbox" checked={slowMode} onChange={e => setSlowMode(e.target.checked)} id="slow-mode" />
              <label htmlFor="slow-mode" style={{ fontSize: '12px', fontWeight: 700, color: slowMode ? '#fff' : '#000', cursor: 'pointer' }}>
                SLOW CONSUMER (1.5s ack delay)
              </label>
            </div>
          </div>
        </Panel>
      </Grid>

      {/* Log Strip */}
      <Panel title={`Message Log — ${selectedTopic} (${sortedEntries.length} messages)`}>
        <div style={{ overflowX: 'auto', paddingBottom: '8px' }}>
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center', minWidth: 'max-content' }}>
            {sortedEntries.length === 0 && (
              <div style={{ color: '#999', fontSize: '12px', padding: '16px' }}>No messages yet. Publish some above.</div>
            )}
            {sortedEntries.map(entry => {
              const isConsumed = entry.consumed || entry.offset < myOffset;
              const isCurrent = entry.offset === myOffset;
              return (
                <div key={entry.offset} style={{
                  border: `2px solid #000`,
                  padding: '8px',
                  minWidth: '80px',
                  maxWidth: '120px',
                  background: isConsumed ? '#e5e5e5' : '#fff',
                  boxShadow: isCurrent ? '3px 3px 0 #000' : '1px 1px 0 #ccc',
                  fontSize: '10px',
                  position: 'relative',
                  flexShrink: 0,
                }}>
                  {/* Offset label */}
                  <div style={{ fontWeight: 700, fontSize: '11px', marginBottom: '4px', borderBottom: '1px solid #000', paddingBottom: '2px' }}>
                    #{entry.offset}
                  </div>
                  {/* Payload preview */}
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: isConsumed ? '#999' : '#000' }}>
                    {typeof entry.payload === 'string' ? entry.payload : JSON.stringify(entry.payload).slice(0, 20)}
                  </div>
                  {/* Consumed indicator */}
                  {isConsumed && (
                    <div style={{ position: 'absolute', top: 2, right: 4, fontSize: '9px', color: '#999' }}>✓</div>
                  )}
                </div>
              );
            })}

            {/* Consumer cursor marker */}
            {sortedEntries.length > 0 && (
              <div style={{
                width: '3px', height: '60px', background: '#ff2b2b',
                marginLeft: '2px', flexShrink: 0,
                position: 'relative',
              }}>
                <div style={{ position: 'absolute', top: '-16px', left: '-20px', fontSize: '9px', fontWeight: 700, color: '#ff2b2b', whiteSpace: 'nowrap' }}>
                  ▼ {groupId}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Consumer groups status */}
        {currentTopic && currentTopic.consumerGroups.length > 0 && (
          <div style={{ marginTop: '8px', fontSize: '11px' }}>
            <div style={{ fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px', fontSize: '10px' }}>Consumer Groups:</div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {currentTopic.consumerGroups.map(g => (
                <div key={g.groupId} style={{ padding: '4px 8px', border: '1px solid #000', background: g.lag > 5 ? '#ff2b2b' : '#f0f0f0', color: g.lag > 5 ? '#fff' : '#000' }}>
                  <strong>{g.groupId}</strong>: offset={g.offset} lag=<span style={{ color: g.lag > 5 ? '#fff' : '#ff2b2b', fontWeight: 700 }}>{g.lag}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
