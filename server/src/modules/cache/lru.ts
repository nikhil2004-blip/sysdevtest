/**
 * LRU Cache — O(1) get/set
 * HashMap<key, Node> + intrusive doubly linked list
 * head = MRU (most recently used), tail = LRU (least recently used)
 */

export interface LRUEntry {
  key: string;
  value: unknown;
}

class DLNode {
  key: string;
  value: unknown;
  prev: DLNode | null = null;
  next: DLNode | null = null;
  constructor(key: string, value: unknown) {
    this.key = key;
    this.value = value;
  }
}

export class LRUCache {
  readonly capacity: number;
  private map: Map<string, DLNode> = new Map();
  private head: DLNode; // sentinel head (MRU side)
  private tail: DLNode; // sentinel tail (LRU side)
  hits = 0;
  misses = 0;
  evictions: string[] = []; // track last evicted key

  constructor(capacity: number) {
    this.capacity = capacity;
    this.head = new DLNode('__head__', null);
    this.tail = new DLNode('__tail__', null);
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }

  private addToHead(node: DLNode): void {
    node.prev = this.head;
    node.next = this.head.next;
    this.head.next!.prev = node;
    this.head.next = node;
  }

  private removeNode(node: DLNode): void {
    node.prev!.next = node.next;
    node.next!.prev = node.prev;
  }

  private moveToHead(node: DLNode): void {
    this.removeNode(node);
    this.addToHead(node);
  }

  get(key: string): unknown | undefined {
    const node = this.map.get(key);
    if (!node) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    this.moveToHead(node);
    return node.value;
  }

  set(key: string, value: unknown): string | null {
    let evictedKey: string | null = null;
    const existing = this.map.get(key);
    if (existing) {
      existing.value = value;
      this.moveToHead(existing);
    } else {
      const node = new DLNode(key, value);
      this.map.set(key, node);
      this.addToHead(node);
      if (this.map.size > this.capacity) {
        // evict LRU (tail.prev)
        const lru = this.tail.prev!;
        this.removeNode(lru);
        this.map.delete(lru.key);
        evictedKey = lru.key;
        this.evictions.push(lru.key);
      }
    }
    return evictedKey;
  }

  /** Return ordered entries from MRU to LRU */
  getEntries(): LRUEntry[] {
    const entries: LRUEntry[] = [];
    let node = this.head.next;
    while (node && node !== this.tail) {
      entries.push({ key: node.key, value: node.value });
      node = node.next;
    }
    return entries;
  }

  get size(): number {
    return this.map.size;
  }
}
