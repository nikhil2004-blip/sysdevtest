/**
 * Load Balancer Mock Workers
 * Each worker has random latency and real in-flight counter
 */

export interface Worker {
  id: string;
  healthy: boolean;
  inFlight: number;
  totalRequests: number;
  weight: number;
  killed: boolean;
}

const workers: Map<string, Worker> = new Map();

// Initialize 4 workers
const WORKER_IDS = ['w1', 'w2', 'w3', 'w4'];
WORKER_IDS.forEach(id => {
  workers.set(id, { id, healthy: true, inFlight: 0, totalRequests: 0, weight: 1, killed: false });
});

export function getWorkers(): Worker[] {
  return [...workers.values()];
}

export function getHealthyWorkers(): Worker[] {
  return [...workers.values()].filter(w => w.healthy);
}

export function getWorkerById(id: string): Worker | undefined {
  return workers.get(id);
}

export function killWorker(id: string): void {
  const w = workers.get(id);
  if (w) { w.killed = true; w.healthy = false; }
}

export function reviveWorker(id: string): void {
  const w = workers.get(id);
  if (w) { w.killed = false; w.healthy = true; }
}

export function setWorkerWeight(id: string, weight: number): void {
  const w = workers.get(id);
  if (w) w.weight = weight;
}

/** Simulate processing a request on a worker with random latency */
export function processRequest(
  workerId: string,
  onComplete: (workerId: string, requestId: string, latencyMs: number) => void,
  requestId: string
): void {
  const w = workers.get(workerId);
  if (!w) return;
  w.inFlight++;
  w.totalRequests++;
  // Random latency 50-500ms
  const latency = 50 + Math.random() * 450;
  setTimeout(() => {
    w.inFlight = Math.max(0, w.inFlight - 1);
    onComplete(workerId, requestId, latency);
  }, latency);
}
