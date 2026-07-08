import { Router, Request, Response } from 'express';
import { getWorkers, getHealthyWorkers, killWorker, reviveWorker, processRequest, setWorkerWeight } from './worker';
import { selectWorker, Strategy } from './strategies';
import { startHealthChecks } from './healthCheck';
import { eventBus } from '../../ws/eventBus';
import type { LBDispatchEvent, LBCompleteEvent, LBHealthChangeEvent, LBStateEvent } from 'brutalstack-shared';

let currentStrategy: Strategy = 'roundRobin';
let reqCounter = 0;

startHealthChecks();

function emitState() {
  const stateEvent: LBStateEvent = {
    type: 'state',
    workers: getWorkers().map(w => ({
      id: w.id, healthy: w.healthy,
      inFlight: w.inFlight, weight: w.weight,
      totalRequests: w.totalRequests,
    })),
    strategy: currentStrategy,
  };
  eventBus.emit('lb', stateEvent);
}

export function lbRoutes(): Router {
  const router = Router();

  // POST /api/lb/request — route to a worker
  router.post('/request', (req: Request, res: Response) => {
    const worker = selectWorker(currentStrategy, getWorkers());
    if (!worker) return res.status(503).json({ error: 'No healthy workers' });

    const requestId = `req_${++reqCounter}`;
    const dispatchEvent: LBDispatchEvent = {
      type: 'dispatch',
      workerId: worker.id,
      inFlight: worker.inFlight,
      requestId,
      strategy: currentStrategy,
    };
    eventBus.emit('lb', dispatchEvent);
    emitState();

    processRequest(worker.id, (workerId, reqId, latencyMs) => {
      const completeEvent: LBCompleteEvent = {
        type: 'complete',
        workerId,
        requestId: reqId,
        latencyMs,
        inFlight: worker.inFlight,
      };
      eventBus.emit('lb', completeEvent);
      emitState();
    }, requestId);

    return res.json({ workerId: worker.id, requestId });
  });

  // POST /api/lb/configure
  router.post('/configure', (req: Request, res: Response) => {
    const { strategy } = req.body as { strategy: Strategy };
    currentStrategy = strategy;
    return res.json({ success: true, strategy });
  });

  // POST /api/lb/killWorker
  router.post('/killWorker', (req: Request, res: Response) => {
    const { workerId } = req.body as { workerId: string };
    killWorker(workerId);
    const event: LBHealthChangeEvent = { type: 'healthChange', workerId, healthy: false };
    eventBus.emit('lb', event);
    emitState();
    return res.json({ success: true });
  });

  // POST /api/lb/reviveWorker
  router.post('/reviveWorker', (req: Request, res: Response) => {
    const { workerId } = req.body as { workerId: string };
    reviveWorker(workerId);
    const event: LBHealthChangeEvent = { type: 'healthChange', workerId, healthy: true };
    eventBus.emit('lb', event);
    emitState();
    return res.json({ success: true });
  });

  // POST /api/lb/setWeight
  router.post('/setWeight', (req: Request, res: Response) => {
    const { workerId, weight } = req.body as { workerId: string; weight: number };
    setWorkerWeight(workerId, weight);
    emitState();
    return res.json({ success: true });
  });

  // GET /api/lb/state
  router.get('/state', (_req: Request, res: Response) => {
    return res.json({
      workers: getWorkers().map(w => ({
        id: w.id, healthy: w.healthy, inFlight: w.inFlight, weight: w.weight, totalRequests: w.totalRequests,
      })),
      strategy: currentStrategy,
    });
  });

  // POST /api/lb/burst — fire multiple requests
  router.post('/burst', async (req: Request, res: Response) => {
    const { count = 10 } = req.body as { count?: number };
    const dispatched: string[] = [];
    for (let i = 0; i < count; i++) {
      await new Promise(r => setTimeout(r, 80));
      const worker = selectWorker(currentStrategy, getWorkers());
      if (!worker) continue;
      const requestId = `req_${++reqCounter}`;
      dispatched.push(requestId);
      const dispatchEvent: LBDispatchEvent = {
        type: 'dispatch', workerId: worker.id, inFlight: worker.inFlight, requestId, strategy: currentStrategy,
      };
      eventBus.emit('lb', dispatchEvent);
      processRequest(worker.id, (wid, rid, lat) => {
        eventBus.emit('lb', { type: 'complete', workerId: wid, requestId: rid, latencyMs: lat, inFlight: worker.inFlight } as LBCompleteEvent);
        emitState();
      }, requestId);
      emitState();
    }
    return res.json({ dispatched });
  });

  return router;
}
