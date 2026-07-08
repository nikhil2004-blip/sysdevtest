import { Router, Request, Response } from 'express';
import { TokenBucket, SlidingWindowLog } from './tokenBucket';
import { eventBus } from '../../ws/eventBus';
import type {
  RateLimitHitDto,
  RateLimitConfigureDto,
  RateLimitAdmitEvent,
  RateLimitRejectEvent,
  RateLimitStateEvent,
} from 'brutalstack-shared';

export const tokenBucket = new TokenBucket(10, 2);
export const slidingWindow = new SlidingWindowLog(10000, 10);

let currentAlgo: 'tokenBucket' | 'slidingWindow' = 'tokenBucket';

export function rateLimitRoutes(): Router {
  const router = Router();

  // POST /api/ratelimit/hit
  router.post('/hit', (req: Request, res: Response) => {
    const { clientId = 'default' } = req.body as RateLimitHitDto;

    let admitted = false;
    let tokensRemaining: number | undefined;

    if (currentAlgo === 'tokenBucket') {
      const result = tokenBucket.tryConsume();
      admitted = result.admitted;
      tokensRemaining = result.tokensRemaining;
    } else {
      const result = slidingWindow.tryConsume(clientId);
      admitted = result.admitted;
    }

    const ts = Date.now();
    if (admitted) {
      const event: RateLimitAdmitEvent = { type: 'admit', ts, clientId, tokensRemaining, algo: currentAlgo };
      eventBus.emit('ratelimit', event);
    } else {
      const event: RateLimitRejectEvent = { type: 'reject', ts, clientId, tokensRemaining, algo: currentAlgo };
      eventBus.emit('ratelimit', event);
    }
    return res.json({ admitted, tokensRemaining });
  });

  // POST /api/ratelimit/configure
  router.post('/configure', (req: Request, res: Response) => {
    const body = req.body as RateLimitConfigureDto;
    currentAlgo = body.algo;

    if (body.algo === 'tokenBucket') {
      tokenBucket.configure(
        body.capacity ?? tokenBucket.capacity,
        body.refillRatePerSec ?? tokenBucket.refillRatePerSec
      );
    } else {
      slidingWindow.configure(
        body.windowMs ?? slidingWindow.windowMs,
        body.limit ?? slidingWindow.limit
      );
    }

    const stateEvent: RateLimitStateEvent = {
      type: 'state',
      algo: currentAlgo,
      capacity: tokenBucket.capacity,
      tokens: tokenBucket.tokens,
      refillRate: tokenBucket.refillRatePerSec,
      windowMs: slidingWindow.windowMs,
      limit: slidingWindow.limit,
    };
    eventBus.emit('ratelimit', stateEvent);
    return res.json({ success: true });
  });

  // GET /api/ratelimit/state
  router.get('/state', (_req: Request, res: Response) => {
    return res.json({
      algo: currentAlgo,
      capacity: tokenBucket.capacity,
      tokens: tokenBucket.tokens,
      refillRate: tokenBucket.refillRatePerSec,
      windowMs: slidingWindow.windowMs,
      limit: slidingWindow.limit,
    });
  });

  // POST /api/ratelimit/hammer — fire burst of synthetic requests
  router.post('/hammer', async (req: Request, res: Response) => {
    const { count = 20, clientId = 'hammer' } = req.body as { count?: number; clientId?: string };
    const results: Array<{ admitted: boolean; ts: number }> = [];

    for (let i = 0; i < count; i++) {
      await new Promise(r => setTimeout(r, 50));
      let admitted = false;
      let tokensRemaining: number | undefined;

      if (currentAlgo === 'tokenBucket') {
        const result = tokenBucket.tryConsume();
        admitted = result.admitted;
        tokensRemaining = result.tokensRemaining;
      } else {
        const result = slidingWindow.tryConsume(clientId);
        admitted = result.admitted;
      }

      const ts = Date.now();
      results.push({ admitted, ts });

      if (admitted) {
        eventBus.emit('ratelimit', { type: 'admit', ts, clientId, tokensRemaining, algo: currentAlgo } as RateLimitAdmitEvent);
      } else {
        eventBus.emit('ratelimit', { type: 'reject', ts, clientId, tokensRemaining, algo: currentAlgo } as RateLimitRejectEvent);
      }
    }

    return res.json({ results });
  });

  return router;
}

/** Export for gateway reuse */
export function gatewayRateLimit(clientId: string): boolean {
  return tokenBucket.tryConsume().admitted;
}
