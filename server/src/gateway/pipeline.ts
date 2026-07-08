/**
 * API Gateway Pipeline: auth -> rate limit -> route
 * Each stage emits a WS event so the UI can render the pipeline trace.
 */

import { Request, Response, NextFunction } from 'express';
import { verifyToken, extractBearerToken } from './auth';
import { matchRoute } from './proxyRouter';
import { gatewayRateLimit } from '../modules/ratelimit/routes';
import { eventBus } from '../ws/eventBus';
import type { GatewayStageEvent, GatewayRequestEvent } from 'brutalstack-shared';

let reqCounter = 0;

// Paths that skip JWT check
const AUTH_SKIP_PATHS = ['/api/auth/login', '/api/auth/register'];

export function gatewayPipeline(req: Request, res: Response, next: NextFunction): void {
  const requestId = `gw_${++reqCounter}`;
  const ts = Date.now();

  // Emit request start
  const reqEvent: GatewayRequestEvent = {
    type: 'request', requestId, method: req.method, path: req.path, ts,
  };
  eventBus.emit('gateway', reqEvent);

  // ─── Stage 1: Auth ───────────────────────────────────────────
  const skipAuth = AUTH_SKIP_PATHS.some(p => req.path.startsWith(p));
  if (!skipAuth) {
    const token = extractBearerToken(req.headers['authorization']);
    const payload = token ? verifyToken(token) : null;
    if (!payload) {
      const event: GatewayStageEvent = {
        type: 'stage', requestId, stage: 'auth', pass: false,
        reason: token ? 'Invalid or expired token' : 'Missing Authorization header',
        ts: Date.now(),
      };
      eventBus.emit('gateway', event);
      res.status(401).json({ error: 'Unauthorized', requestId });
      return;
    }
    eventBus.emit('gateway', { type: 'stage', requestId, stage: 'auth', pass: true, ts: Date.now() } as GatewayStageEvent);
    (req as unknown as Record<string, unknown>)['jwtPayload'] = payload;
  } else {
    eventBus.emit('gateway', { type: 'stage', requestId, stage: 'auth', pass: true, reason: 'auth endpoint (skip)', ts: Date.now() } as GatewayStageEvent);
  }

  // ─── Stage 2: Rate Limit ─────────────────────────────────────
  const clientId = req.headers['x-client-id'] as string ?? req.ip ?? 'default';
  const admitted = gatewayRateLimit(clientId);
  if (!admitted) {
    const event: GatewayStageEvent = {
      type: 'stage', requestId, stage: 'rateLimit', pass: false,
      reason: 'Too many requests', ts: Date.now(),
    };
    eventBus.emit('gateway', event);
    res.status(429).json({ error: 'Too many requests', requestId });
    return;
  }
  eventBus.emit('gateway', { type: 'stage', requestId, stage: 'rateLimit', pass: true, ts: Date.now() } as GatewayStageEvent);

  // ─── Stage 3: Route ──────────────────────────────────────────
  const rule = matchRoute(req.method, req.path);
  if (!rule) {
    const event: GatewayStageEvent = {
      type: 'stage', requestId, stage: 'route', pass: false,
      reason: `No route matched for ${req.method} ${req.path}`, ts: Date.now(),
    };
    eventBus.emit('gateway', event);
    res.status(404).json({ error: 'Not found', requestId });
    return;
  }
  eventBus.emit('gateway', {
    type: 'stage', requestId, stage: 'route', pass: true,
    reason: `→ ${rule.targetModule}: ${rule.description}`, ts: Date.now(),
  } as GatewayStageEvent);

  next();
}
