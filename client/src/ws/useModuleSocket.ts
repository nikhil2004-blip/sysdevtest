import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * useModuleSocket — subscribe to a module's WS event stream
 * Channel maps to /ws/<channel>
 */
export function useModuleSocket<T>(channel: string) {
  const [events, setEvents] = useState<T[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname;
    const port = import.meta.env.DEV ? '3001' : window.location.port;
    const url = `${protocol}//${host}:${port}/ws/${channel}`;

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onerror = () => setConnected(false);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as T;
        setEvents(prev => [...prev.slice(-200), data]); // keep last 200 events
      } catch {
        // ignore parse errors
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [channel]);

  const send = useCallback((data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const clearEvents = useCallback(() => setEvents([]), []);

  return { events, connected, send, clearEvents };
}

/**
 * useLatestEvent — returns only the most recent event of a specific type
 */
export function useLatestEvent<T>(events: T[], type: string): T | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i] as Record<string, unknown>;
    if (e['type'] === type) return events[i];
  }
  return null;
}
