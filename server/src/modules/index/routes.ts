import { Router, Request, Response } from 'express';
import { InvertedIndex } from './invertedIndex';
import { generateCorpus } from './corpus';
import { eventBus } from '../../ws/eventBus';
import type { IndexQueryTraceEvent } from 'brutalstack-shared';

const idx = new InvertedIndex();
const corpus = generateCorpus();
corpus.forEach(doc => idx.addDocument(doc));

export function indexRoutes(): Router {
  const router = Router();

  // GET /api/index/search?q=&mode=index|scan&operator=AND|OR
  router.get('/search', (req: Request, res: Response) => {
    const q = (req.query['q'] as string) ?? '';
    const mode = (req.query['mode'] as string) === 'scan' ? 'scan' : 'index';
    const operator = (req.query['operator'] as string)?.toUpperCase() === 'AND' ? 'AND' : 'OR';

    if (!q) return res.json({ results: [], tookMs: 0, mode, tokens: [] });

    let results: Array<{ docId: number; title: string; snippet: string; score: number }>;
    let tokens: string[];
    let postings: Array<{ term: string; docCount: number }> = [];
    let tookMs: number;

    if (mode === 'index') {
      const start = process.hrtime.bigint();
      const searchResult = idx.search(q, operator as 'AND' | 'OR');
      const end = process.hrtime.bigint();
      tookMs = Number(end - start) / 1_000_000;
      results = searchResult.results;
      tokens = searchResult.tokens;
      postings = searchResult.postings;
    } else {
      const start = process.hrtime.bigint();
      const scanResult = idx.linearScan(q);
      const end = process.hrtime.bigint();
      tookMs = Number(end - start) / 1_000_000;
      results = scanResult.results;
      tokens = scanResult.tokens;
    }

    const traceEvent: IndexQueryTraceEvent = {
      type: 'queryTrace',
      query: q,
      tokens,
      mode,
      postings,
      results: results.map(r => ({ docId: r.docId, title: r.title, score: r.score })),
      tookMs,
    };
    eventBus.emit('index', traceEvent);

    return res.json({ results, tookMs: Math.round(tookMs * 1000) / 1000, mode, tokens, postings });
  });

  // GET /api/index/stats
  router.get('/stats', (_req: Request, res: Response) => {
    return res.json({ termCount: idx.getTermCount(), docCount: idx.getDocCount() });
  });

  // GET /api/index/postings?term=
  router.get('/postings', (req: Request, res: Response) => {
    const term = (req.query['term'] as string) ?? '';
    if (!term) return res.json({ postings: [] });
    return res.json({ postings: idx.getPostingsForTerm(term) });
  });

  return router;
}
