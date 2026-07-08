import { getWorkers, killWorker, reviveWorker } from './worker';
import { eventBus } from '../../ws/eventBus';
import type { LBHealthChangeEvent } from 'brutalstack-shared';

let healthCheckInterval: ReturnType<typeof setInterval> | null = null;

export function startHealthChecks(): void {
  if (healthCheckInterval) return;
  healthCheckInterval = setInterval(() => {
    const workers = getWorkers();
    for (const w of workers) {
      const wasHealthy = w.healthy;
      // If manually killed, stays unhealthy; otherwise healthy
      if (!w.killed && !w.healthy) {
        w.healthy = true;
        const event: LBHealthChangeEvent = { type: 'healthChange', workerId: w.id, healthy: true };
        eventBus.emit('lb', event);
      }
    }
  }, 2000);
}

export function stopHealthChecks(): void {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval);
    healthCheckInterval = null;
  }
}
