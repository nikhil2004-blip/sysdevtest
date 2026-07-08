/**
 * Load Balancer Strategies
 * Round Robin, Weighted Round Robin (smooth), Least Connections
 */

import { Worker } from './worker';

// Round Robin state
let rrCursor = 0;

/** Simple Round Robin */
export function roundRobin(workers: Worker[]): Worker | null {
  const healthy = workers.filter(w => w.healthy);
  if (healthy.length === 0) return null;
  const w = healthy[rrCursor % healthy.length];
  rrCursor = (rrCursor + 1) % healthy.length;
  return w;
}

// Weighted Round Robin (Smooth Weighted Round Robin — SWRR algorithm)
// Each worker has a current weight that fluctuates to ensure smooth distribution
const currentWeights: Map<string, number> = new Map();

export function weightedRoundRobin(workers: Worker[]): Worker | null {
  const healthy = workers.filter(w => w.healthy);
  if (healthy.length === 0) return null;

  // Initialize current weights if needed
  healthy.forEach(w => {
    if (!currentWeights.has(w.id)) currentWeights.set(w.id, 0);
  });

  const total = healthy.reduce((sum, w) => sum + w.weight, 0);

  // Increase each worker's current weight by its effective weight
  healthy.forEach(w => {
    currentWeights.set(w.id, (currentWeights.get(w.id) ?? 0) + w.weight);
  });

  // Pick the one with highest current weight
  let best: Worker | null = null;
  let bestWeight = -Infinity;
  for (const w of healthy) {
    const cw = currentWeights.get(w.id) ?? 0;
    if (cw > bestWeight) {
      bestWeight = cw;
      best = w;
    }
  }

  // Reduce winner's weight by total
  if (best) {
    currentWeights.set(best.id, (currentWeights.get(best.id) ?? 0) - total);
  }

  return best;
}

/** Least Connections — pick worker with fewest in-flight requests */
export function leastConnections(workers: Worker[]): Worker | null {
  const healthy = workers.filter(w => w.healthy);
  if (healthy.length === 0) return null;
  return healthy.reduce((min, w) => w.inFlight < min.inFlight ? w : min);
}

export type Strategy = 'roundRobin' | 'weightedRoundRobin' | 'leastConnections';

export function selectWorker(strategy: Strategy, workers: Worker[]): Worker | null {
  switch (strategy) {
    case 'roundRobin': return roundRobin(workers);
    case 'weightedRoundRobin': return weightedRoundRobin(workers);
    case 'leastConnections': return leastConnections(workers);
    default: return roundRobin(workers);
  }
}
