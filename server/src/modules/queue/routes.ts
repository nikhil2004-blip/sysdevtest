import { Router, Request, Response } from 'express';
import { broker } from './broker';
import { eventBus } from '../../ws/eventBus';
import type { QueuePublishEvent, QueueStateEvent } from 'brutalstack-shared';

function emitQueueState() {
  const stateEvent: QueueStateEvent = { type: 'state', topics: broker.getTopicState() };
  eventBus.emit('queue', stateEvent);
}

export function queueRoutes(): Router {
  const router = Router();

  // POST /api/queue/:topic/publish
  router.post('/:topic/publish', (req: Request, res: Response) => {
    const topicName = req.params['topic'];
    const { payload } = req.body as { payload: unknown };

    const msg = broker.publish(topicName, payload ?? { text: `message_${Date.now()}` });

    const event: QueuePublishEvent = {
      type: 'publish',
      topic: topicName,
      offset: msg.offset,
      payload: msg.payload,
      ts: msg.ts,
    };
    eventBus.emit('queue', event);
    emitQueueState();

    return res.json({ success: true, offset: msg.offset });
  });

  // POST /api/queue/:topic/burst — produce multiple messages
  router.post('/:topic/burst', async (req: Request, res: Response) => {
    const topicName = req.params['topic'];
    const { count = 10, intervalMs = 200 } = req.body as { count?: number; intervalMs?: number };

    const offsets: number[] = [];
    for (let i = 0; i < count; i++) {
      if (i > 0) await new Promise(r => setTimeout(r, intervalMs));
      const msg = broker.publish(topicName, { text: `burst_${i}`, i });
      offsets.push(msg.offset);
      eventBus.emit('queue', { type: 'publish', topic: topicName, offset: msg.offset, payload: msg.payload, ts: msg.ts } as QueuePublishEvent);
      emitQueueState();
    }
    return res.json({ offsets });
  });

  // POST /api/queue/create-topic
  router.post('/create-topic', (req: Request, res: Response) => {
    const { name } = req.body as { name: string };
    if (!name) return res.status(400).json({ error: 'name required' });
    broker.createTopic(name);
    emitQueueState();
    return res.json({ success: true });
  });

  // GET /api/queue/state
  router.get('/state', (_req: Request, res: Response) => {
    return res.json({ topics: broker.getTopicState() });
  });

  // GET /api/queue/:topic/log
  router.get('/:topic/log', (req: Request, res: Response) => {
    const topicName = req.params['topic'];
    const from = parseInt((req.query['from'] as string) ?? '0', 10);
    const limit = parseInt((req.query['limit'] as string) ?? '50', 10);
    return res.json({ log: broker.getLog(topicName, from, limit) });
  });

  return router;
}
