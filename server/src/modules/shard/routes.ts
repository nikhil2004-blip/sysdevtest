import { Router, Request, Response } from 'express';
import { ConsistentHashRing } from './consistentHashRing';
import { computeNaiveMovedKeys, naiveModHash } from './naiveModHash';
import { eventBus } from '../../ws/eventBus';
import type { ShardRemapEvent, ShardStateEvent } from 'brutalstack-shared';

const ring = new ConsistentHashRing();
// Initialize with 3 shards
['shard-A', 'shard-B', 'shard-C'].forEach(s => ring.addShard(s));

// Tracked keys for visualization
const trackedKeys = new Map<string, string>(); // key -> current shardId

function buildKeyState(): Array<{ key: string; hash: number; shardId: string }> {
  const result: Array<{ key: string; hash: number; shardId: string }> = [];
  for (const [key] of trackedKeys) {
    const lookup = ring.lookup(key);
    if (lookup) result.push({ key, hash: lookup.hash, shardId: lookup.shardId });
  }
  return result;
}

function emitState() {
  const stateEvent: ShardStateEvent = {
    type: 'state',
    ring: ring.getRingPoints().slice(0, 50), // show sample of ring points
    shards: ring.getShards(),
    keys: buildKeyState(),
  };
  eventBus.emit('shard', stateEvent);
}

export function shardRoutes(): Router {
  const router = Router();

  // POST /api/shard/lookup
  router.post('/lookup', (req: Request, res: Response) => {
    const { key } = req.body as { key: string };
    if (!key) return res.status(400).json({ error: 'key required' });
    const result = ring.lookup(key);
    if (!result) return res.status(503).json({ error: 'Ring empty' });
    trackedKeys.set(key, result.shardId);
    emitState();
    return res.json(result);
  });

  // POST /api/shard/addNode
  router.post('/addNode', (req: Request, res: Response) => {
    const { shardId } = req.body as { shardId: string };
    if (!shardId) return res.status(400).json({ error: 'shardId required' });

    // Save current mapping
    const oldMap = new Map<string, string>(trackedKeys);
    const oldN = ring.getShards().length;

    ring.addShard(shardId);
    const newN = ring.getShards().length;

    // Recompute positions & find moved keys
    const movedKeys = ring.computeMovedKeys([...trackedKeys.keys()], oldMap);
    movedKeys.forEach(k => {
      const result = ring.lookup(k);
      if (result) trackedKeys.set(k, result.shardId);
    });

    const naiveMoved = computeNaiveMovedKeys([...trackedKeys.keys()], oldN, newN);
    const remapEvent: ShardRemapEvent = {
      type: 'remap',
      movedKeys,
      consistentMovedCount: movedKeys.length,
      naiveMovedCount: naiveMoved,
      totalKeys: trackedKeys.size,
      operation: 'add',
      shardId,
    };
    eventBus.emit('shard', remapEvent);
    emitState();
    return res.json({ success: true, movedKeys: movedKeys.length, naiveMoved, shards: ring.getShards() });
  });

  // POST /api/shard/removeNode
  router.post('/removeNode', (req: Request, res: Response) => {
    const { shardId } = req.body as { shardId: string };
    if (!shardId) return res.status(400).json({ error: 'shardId required' });

    const oldMap = new Map<string, string>(trackedKeys);
    const oldN = ring.getShards().length;

    ring.removeShard(shardId);
    const newN = ring.getShards().length;
    if (newN === 0) return res.status(400).json({ error: 'Cannot remove last shard' });

    const movedKeys = ring.computeMovedKeys([...trackedKeys.keys()], oldMap);
    movedKeys.forEach(k => {
      const result = ring.lookup(k);
      if (result) trackedKeys.set(k, result.shardId);
    });

    const naiveMoved = computeNaiveMovedKeys([...trackedKeys.keys()], oldN, newN);
    const remapEvent: ShardRemapEvent = {
      type: 'remap',
      movedKeys,
      consistentMovedCount: movedKeys.length,
      naiveMovedCount: naiveMoved,
      totalKeys: trackedKeys.size,
      operation: 'remove',
      shardId,
    };
    eventBus.emit('shard', remapEvent);
    emitState();
    return res.json({ success: true, movedKeys: movedKeys.length, naiveMoved, shards: ring.getShards() });
  });

  // POST /api/shard/seed — add sample keys
  router.post('/seed', (req: Request, res: Response) => {
    const { keys } = req.body as { keys?: string[] };
    const sampleKeys = keys ?? Array.from({ length: 20 }, (_, i) => `key_${i}`);
    sampleKeys.forEach(k => {
      const result = ring.lookup(k);
      if (result) trackedKeys.set(k, result.shardId);
    });
    emitState();
    return res.json({ seeded: sampleKeys.length });
  });

  // GET /api/shard/state
  router.get('/state', (_req: Request, res: Response) => {
    return res.json({
      shards: ring.getShards(),
      keys: buildKeyState(),
      ringPoints: ring.getRingPoints().length,
    });
  });

  return router;
}
