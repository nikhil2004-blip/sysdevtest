/**
 * EventBus — typed pub/sub for pushing state-change events to WebSocket clients.
 * The frontend subscribes per module; events are broadcast to all matching subscribers.
 */

import { WebSocket } from 'ws';

type Channel =
  | 'bloom'
  | 'cache'
  | 'shard'
  | 'ratelimit'
  | 'lb'
  | 'gateway'
  | 'index'
  | 'queue';

class EventBus {
  private subscribers: Map<Channel, Set<WebSocket>> = new Map();

  subscribe(channel: Channel, ws: WebSocket): void {
    if (!this.subscribers.has(channel)) {
      this.subscribers.set(channel, new Set());
    }
    this.subscribers.get(channel)!.add(ws);
  }

  unsubscribe(ws: WebSocket): void {
    for (const subs of this.subscribers.values()) {
      subs.delete(ws);
    }
  }

  emit(channel: Channel, event: unknown): void {
    const subs = this.subscribers.get(channel);
    if (!subs || subs.size === 0) return;
    const msg = JSON.stringify(event);
    for (const ws of subs) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(msg);
        } catch {
          // Socket closed between readyState check and send
          subs.delete(ws);
        }
      } else {
        subs.delete(ws);
      }
    }
  }
}

export const eventBus = new EventBus();
