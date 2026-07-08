import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cors from 'cors';
import { eventBus } from './ws/eventBus';
import { bloomRoutes } from './modules/bloom/routes';
import { cacheRoutes } from './modules/cache/routes';
import { rateLimitRoutes } from './modules/ratelimit/routes';
import { lbRoutes } from './modules/lb/routes';
import { shardRoutes } from './modules/shard/routes';
import { indexRoutes } from './modules/index/routes';
import { queueRoutes } from './modules/queue/routes';
import { lazyloadRoutes } from './modules/lazyload/routes';
import { issueToken } from './gateway/auth';
import { routingTable } from './gateway/proxyRouter';
import { broker } from './modules/queue/broker';

const PORT = 3001;

const app = express();
app.use(cors({ origin: 'http://localhost:5173', credentials: true }));
app.use(express.json());

// ─── Auth routes (NO gateway pipeline — these are the auth endpoints) ────────
app.post('/api/auth/login', (req, res) => {
  const { username = 'demo', password } = req.body as { username?: string; password?: string };
  // For this learning simulator, accept any username (no real auth required)
  const token = issueToken(username);
  res.json({ token, username });
});

app.get('/api/auth/routing-table', (_req, res) => {
  res.json({ rules: routingTable });
});

// ─── Module routes (direct mount, no gateway pipeline for dev ease) ──────────
// The gateway pipeline is a separate demonstration module
app.use('/api/bloom', bloomRoutes());
app.use('/api/cache', cacheRoutes());
app.use('/api/ratelimit', rateLimitRoutes());
app.use('/api/lb', lbRoutes());
app.use('/api/shard', shardRoutes());
app.use('/api/index', indexRoutes());
app.use('/api/queue', queueRoutes());
app.use('/api/lazyload', lazyloadRoutes());

// ─── Gateway demo endpoint (uses the full pipeline) ─────────────────────────
import { gatewayPipeline } from './gateway/pipeline';

app.post('/api/gateway/demo', gatewayPipeline, (req, res) => {
  res.json({ success: true, message: 'Passed all gateway stages', path: req.path });
});

// ─── HTTP server + WebSocket server ──────────────────────────────────────────
const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer });

type Channel = 'bloom' | 'cache' | 'shard' | 'ratelimit' | 'lb' | 'gateway' | 'index' | 'queue';

wss.on('connection', (ws: WebSocket, req) => {
  const url = req.url ?? '';
  // Extract channel from URL: /ws/bloom, /ws/cache, etc.
  const channelMatch = url.match(/^\/ws\/(\w+)/);

  if (channelMatch) {
    const channel = channelMatch[1] as Channel;
    eventBus.subscribe(channel, ws);
    console.log(`[WS] Client subscribed to channel: ${channel}`);
  }

  ws.on('message', (data: Buffer) => {
    try {
      const msg = JSON.parse(data.toString()) as { type: string; topic?: string; groupId?: string; offset?: number };

      if (msg.type === 'subscribe' && msg.topic && msg.groupId) {
        // Queue consumer subscription
        broker.subscribe(msg.topic, msg.groupId, ws);
        // Also subscribe to queue channel for state events
        eventBus.subscribe('queue', ws);
        console.log(`[WS] Queue subscribe: topic=${msg.topic} group=${msg.groupId}`);
      }

      if (msg.type === 'ack' && msg.topic && msg.groupId && msg.offset !== undefined) {
        const advanced = broker.ack(msg.topic, msg.groupId, msg.offset);
        if (advanced) {
          const { QueueAckEvent } = {} as never; // type only
          eventBus.emit('queue', {
            type: 'ack',
            topic: msg.topic,
            groupId: msg.groupId,
            offset: msg.offset,
          });
        }
      }
    } catch {
      // Ignore parse errors
    }
  });

  ws.on('close', () => {
    eventBus.unsubscribe(ws);
    broker.unsubscribe(ws);
  });

  ws.on('error', () => {
    eventBus.unsubscribe(ws);
    broker.unsubscribe(ws);
  });
});

httpServer.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════╗
  ║  BRUTALSTACK Server running          ║
  ║  HTTP:  http://localhost:${PORT}       ║
  ║  WS:    ws://localhost:${PORT}/ws/*    ║
  ╚══════════════════════════════════════╝
  `);
});

export default app;
