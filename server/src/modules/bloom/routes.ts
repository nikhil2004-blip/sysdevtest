import { Router, Request, Response } from 'express';
import { BloomFilter } from './bloomFilter';
import { eventBus } from '../../ws/eventBus';
import type {
  BloomInsertDto,
  BloomConfigureDto,
  BloomCheckResult,
  BloomStatsResult,
  BloomBitSetEvent,
  BloomCheckTraceEvent,
  BloomStatsEvent,
} from 'brutalstack-shared';

// Singleton bloom filter instance (default: m=256, k=3)
export let filter = new BloomFilter(256, 3);

// Secondary filter for comparison mode
export let filterB = new BloomFilter(512, 5);

// Track inserted keys for use-case demo
const insertedKeys = new Set<string>();

export function bloomRoutes(): Router {
  const router = Router();

  // POST /api/bloom/insert
  router.post('/insert', (req: Request, res: Response) => {
    const { key } = req.body as BloomInsertDto;
    if (!key) return res.status(400).json({ error: 'key required' });

    const result = filter.insert(key);
    insertedKeys.add(key);

    const event: BloomBitSetEvent = {
      type: 'bitSet',
      key,
      indices: result.indices,
      hashFns: result.hashFns,
      alreadySet: result.alreadySet,
    };
    eventBus.emit('bloom', event);

    // Also emit updated stats
    emitStats();

    return res.json({ success: true, ...result });
  });

  // GET /api/bloom/check?key=
  router.get('/check', (req: Request, res: Response) => {
    const key = req.query['key'] as string;
    if (!key) return res.status(400).json({ error: 'key required' });

    const result = filter.mightContain(key);

    const traceEvent: BloomCheckTraceEvent = {
      type: 'checkTrace',
      key,
      bits: result.bits,
      possiblyPresent: result.possiblyPresent,
    };
    eventBus.emit('bloom', traceEvent);

    const out: BloomCheckResult = {
      possiblyPresent: result.possiblyPresent,
      bitsChecked: result.bits,
    };
    return res.json(out);
  });

  // POST /api/bloom/configure
  router.post('/configure', (req: Request, res: Response) => {
    const body = req.body as BloomConfigureDto;

    let m = body.m;
    let k = body.k;

    if (body.n !== undefined && body.targetFpRate !== undefined) {
      const optimal = BloomFilter.computeOptimal(body.n, body.targetFpRate);
      m = optimal.m;
      k = optimal.k;
    }

    if (m === undefined || k === undefined) {
      return res.status(400).json({ error: 'm and k required, or n and targetFpRate' });
    }

    filter.reset(m, k);
    insertedKeys.clear();
    emitStats();

    return res.json({ m, k, message: 'Filter reset with new config' });
  });

  // POST /api/bloom/configure-b (second filter for comparison)
  router.post('/configure-b', (req: Request, res: Response) => {
    const body = req.body as BloomConfigureDto;
    let m = body.m ?? filterB.m;
    let k = body.k ?? filterB.k;
    if (body.n !== undefined && body.targetFpRate !== undefined) {
      const opt = BloomFilter.computeOptimal(body.n, body.targetFpRate);
      m = opt.m; k = opt.k;
    }
    filterB.reset(m, k);
    return res.json({ m, k });
  });

  // POST /api/bloom/insert-b (insert into filter B)
  router.post('/insert-b', (req: Request, res: Response) => {
    const { key } = req.body as BloomInsertDto;
    if (!key) return res.status(400).json({ error: 'key required' });
    const result = filterB.insert(key);
    return res.json({ success: true, ...result });
  });

  // GET /api/bloom/check-b?key=
  router.get('/check-b', (req: Request, res: Response) => {
    const key = req.query['key'] as string;
    if (!key) return res.status(400).json({ error: 'key required' });
    return res.json(filterB.mightContain(key));
  });

  // GET /api/bloom/stats
  router.get('/stats', (_req: Request, res: Response) => {
    const empiricalFp = filter.measureEmpiricalFp(500);
    const out: BloomStatsResult = {
      m: filter.m,
      k: filter.k,
      n: filter.n,
      fillRatio: filter.fillRatio,
      theoreticalFp: filter.theoreticalFp,
      empiricalFp,
      bitsSet: filter.bitsSet,
    };
    return res.json(out);
  });

  // GET /api/bloom/bits — full bit array for rendering
  router.get('/bits', (_req: Request, res: Response) => {
    return res.json({ bits: filter.getBitArray(), m: filter.m });
  });

  // GET /api/bloom/bits-b
  router.get('/bits-b', (_req: Request, res: Response) => {
    return res.json({ bits: filterB.getBitArray(), m: filterB.m });
  });

  // GET /api/bloom/stats-b
  router.get('/stats-b', (_req: Request, res: Response) => {
    const empiricalFp = filterB.measureEmpiricalFp(500);
    return res.json({
      m: filterB.m, k: filterB.k, n: filterB.n,
      fillRatio: filterB.fillRatio,
      theoreticalFp: filterB.theoreticalFp,
      empiricalFp, bitsSet: filterB.bitsSet,
    });
  });

  // POST /api/bloom/optimal — compute optimal m, k
  router.post('/optimal', (req: Request, res: Response) => {
    const { n, targetFpRate } = req.body as { n: number; targetFpRate: number };
    if (!n || !targetFpRate) return res.status(400).json({ error: 'n and targetFpRate required' });
    const result = BloomFilter.computeOptimal(n, targetFpRate);
    return res.json(result);
  });

  // POST /api/bloom/url-check — use-case demo: URL already crawled?
  router.post('/url-check', (req: Request, res: Response) => {
    const { url } = req.body as { url: string };
    if (!url) return res.status(400).json({ error: 'url required' });
    const result = filter.mightContain(url);
    return res.json({
      alreadyCrawled: result.possiblyPresent,
      bits: result.bits,
    });
  });

  // POST /api/bloom/url-insert — mark URL as crawled
  router.post('/url-insert', (req: Request, res: Response) => {
    const { url } = req.body as { url: string };
    if (!url) return res.status(400).json({ error: 'url required' });
    const result = filter.insert(url);
    insertedKeys.add(url);
    eventBus.emit('bloom', {
      type: 'bitSet', key: url,
      indices: result.indices,
      hashFns: result.hashFns,
      alreadySet: result.alreadySet,
    } as BloomBitSetEvent);
    emitStats();
    return res.json({ success: true });
  });

  return router;
}

function emitStats() {
  const empiricalFp = filter.measureEmpiricalFp(200);
  const statsEvent: BloomStatsEvent = {
    type: 'stats',
    m: filter.m,
    k: filter.k,
    n: filter.n,
    fillRatio: filter.fillRatio,
    theoreticalFp: filter.theoreticalFp,
    empiricalFp,
  };
  eventBus.emit('bloom', statsEvent);
}
