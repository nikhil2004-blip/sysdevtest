/**
 * Real Inverted Index
 * Map<term, Array<{docId, termFreq}>> (postings list)
 * Boolean AND/OR + TF-IDF scoring
 */

import { tokenize } from './tokenizer';

export interface Document {
  id: number;
  title: string;
  body: string;
}

interface Posting {
  docId: number;
  termFreq: number;
}

export class InvertedIndex {
  private index: Map<string, Posting[]> = new Map();
  private docs: Map<number, Document> = new Map();

  addDocument(doc: Document): void {
    this.docs.set(doc.id, doc);
    const tokens = tokenize(`${doc.title} ${doc.body}`);
    const freq = new Map<string, number>();
    tokens.forEach(t => freq.set(t, (freq.get(t) ?? 0) + 1));

    for (const [term, tf] of freq) {
      const postings = this.index.get(term) ?? [];
      postings.push({ docId: doc.id, termFreq: tf });
      this.index.set(term, postings);
    }
  }

  /** Search with boolean AND/OR + TF-IDF scoring */
  search(
    query: string,
    mode: 'AND' | 'OR' = 'OR'
  ): {
    results: Array<{ docId: number; title: string; snippet: string; score: number }>;
    tokens: string[];
    postings: Array<{ term: string; docCount: number }>;
  } {
    const tokens = tokenize(query);
    if (tokens.length === 0) return { results: [], tokens, postings: [] };

    const totalDocs = this.docs.size;
    const postingsInfo: Array<{ term: string; docCount: number }> = [];

    // Retrieve postings for each token
    const termPostings = tokens.map(term => {
      const p = this.index.get(term) ?? [];
      postingsInfo.push({ term, docCount: p.length });
      return { term, postings: p };
    });

    // Score map
    const scores = new Map<number, number>();

    if (mode === 'AND') {
      if (termPostings.some(tp => tp.postings.length === 0)) {
        return { results: [], tokens, postings: postingsInfo };
      }
      // Intersect docId sets
      const sets = termPostings.map(tp => new Set(tp.postings.map(p => p.docId)));
      const intersection = [...sets[0]].filter(id => sets.every(s => s.has(id)));

      intersection.forEach(docId => {
        let score = 0;
        termPostings.forEach(({ term, postings }) => {
          const posting = postings.find(p => p.docId === docId);
          if (!posting) return;
          const tf = posting.termFreq;
          const df = postings.length;
          const idf = Math.log(totalDocs / Math.max(1, df));
          score += tf * idf;
        });
        scores.set(docId, score);
      });
    } else {
      // OR: union of all docIds
      termPostings.forEach(({ term, postings }) => {
        const df = postings.length;
        const idf = Math.log(totalDocs / Math.max(1, df));
        postings.forEach(({ docId, termFreq }) => {
          const existing = scores.get(docId) ?? 0;
          scores.set(docId, existing + termFreq * idf);
        });
      });
    }

    // Sort by score descending
    const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    const results = sorted.map(([docId, score]) => {
      const doc = this.docs.get(docId)!;
      const snippet = doc.body.slice(0, 120) + (doc.body.length > 120 ? '...' : '');
      return { docId, title: doc.title, snippet, score: Math.round(score * 100) / 100 };
    });

    return { results, tokens, postings: postingsInfo };
  }

  /** Linear scan without index (for comparison) */
  linearScan(
    query: string
  ): {
    results: Array<{ docId: number; title: string; snippet: string; score: number }>;
    tokens: string[];
  } {
    const tokens = tokenize(query);
    const results: Array<{ docId: number; title: string; snippet: string; score: number }> = [];

    for (const [, doc] of this.docs) {
      const docTokens = tokenize(`${doc.title} ${doc.body}`);
      let score = 0;
      tokens.forEach(t => {
        score += docTokens.filter(dt => dt === t).length;
      });
      if (score > 0) {
        results.push({
          docId: doc.id,
          title: doc.title,
          snippet: doc.body.slice(0, 120),
          score,
        });
      }
    }
    results.sort((a, b) => b.score - a.score);
    return { results: results.slice(0, 20), tokens };
  }

  getTermCount(): number {
    return this.index.size;
  }

  getDocCount(): number {
    return this.docs.size;
  }

  getPostingsForTerm(term: string): Posting[] {
    return this.index.get(term) ?? [];
  }
}
