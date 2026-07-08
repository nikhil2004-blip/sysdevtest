/**
 * Path-based proxy routing table.
 * First-match-wins — actually used for dispatch, not just display.
 */

export interface RouteRule {
  id: string;
  method: string | '*';
  pathPrefix: string;
  targetModule: string;
  description: string;
}

export const routingTable: RouteRule[] = [
  { id: 'r1', method: '*', pathPrefix: '/api/bloom', targetModule: 'bloom', description: 'Bloom Filter Lab' },
  { id: 'r2', method: '*', pathPrefix: '/api/cache', targetModule: 'cache', description: 'Cache Lab' },
  { id: 'r3', method: '*', pathPrefix: '/api/lazyload', targetModule: 'lazyload', description: 'Lazy Loading Demo' },
  { id: 'r4', method: '*', pathPrefix: '/api/shard', targetModule: 'shard', description: 'Sharding Simulator' },
  { id: 'r5', method: '*', pathPrefix: '/api/ratelimit', targetModule: 'ratelimit', description: 'Rate Limiter' },
  { id: 'r6', method: '*', pathPrefix: '/api/lb', targetModule: 'lb', description: 'Load Balancer' },
  { id: 'r7', method: '*', pathPrefix: '/api/index', targetModule: 'index', description: 'Inverted Index' },
  { id: 'r8', method: '*', pathPrefix: '/api/queue', targetModule: 'queue', description: 'Message Queue' },
  { id: 'r9', method: '*', pathPrefix: '/api/auth', targetModule: 'auth', description: 'Auth (JWT)' },
];

export function matchRoute(method: string, path: string): RouteRule | null {
  for (const rule of routingTable) {
    if (rule.method !== '*' && rule.method.toUpperCase() !== method.toUpperCase()) continue;
    if (path.startsWith(rule.pathPrefix)) return rule;
  }
  return null;
}
