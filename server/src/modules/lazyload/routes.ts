import { Router, Request, Response } from 'express';
import { dataset } from './dataset';

const PAGE_SIZE = 20;

export function lazyloadRoutes(): Router {
  const router = Router();

  // GET /api/lazyload/page?cursor=0&mode=lazy|eager
  router.get('/page', (req: Request, res: Response) => {
    const cursor = parseInt((req.query['cursor'] as string) ?? '0', 10);
    const mode = (req.query['mode'] as string) === 'eager' ? 'eager' : 'lazy';

    const start = process.hrtime.bigint();

    let records;
    let totalBytes = 0;

    if (mode === 'eager') {
      // Return everything at once
      records = dataset;
      totalBytes = JSON.stringify(records).length;
    } else {
      // Return just this page
      records = dataset.slice(cursor, cursor + PAGE_SIZE);
      totalBytes = JSON.stringify(records).length;
    }

    const end = process.hrtime.bigint();
    const tookMs = Number(end - start) / 1_000_000;

    const hasMore = mode === 'lazy' && cursor + PAGE_SIZE < dataset.length;

    return res.json({
      records,
      cursor: hasMore ? cursor + PAGE_SIZE : null,
      hasMore,
      total: dataset.length,
      tookMs: Math.round(tookMs * 1000) / 1000,
      payloadBytes: totalBytes,
      mode,
    });
  });

  // GET /api/lazyload/stats
  router.get('/stats', (_req: Request, res: Response) => {
    return res.json({ total: dataset.length, pageSize: PAGE_SIZE });
  });

  return router;
}
