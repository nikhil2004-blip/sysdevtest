/**
 * LFU Cache — O(1) get/set
 * HashMap<key, {value, freq}> + HashMap<freq, DoublyLinkedList<key>> + minFreq tracking
 */

class LFUNode {
  key: string;
  value: unknown;
  freq: number;
  prev: LFUNode | null = null;
  next: LFUNode | null = null;
  constructor(key: string, value: unknown, freq = 1) {
    this.key = key;
    this.value = value;
    this.freq = freq;
  }
}

class FreqList {
  head: LFUNode;
  tail: LFUNode;
  size = 0;
  constructor() {
    this.head = new LFUNode('__head__', null, 0);
    this.tail = new LFUNode('__tail__', null, 0);
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }
  addToHead(node: LFUNode): void {
    node.prev = this.head;
    node.next = this.head.next;
    this.head.next!.prev = node;
    this.head.next = node;
    this.size++;
  }
  removeNode(node: LFUNode): void {
    node.prev!.next = node.next;
    node.next!.prev = node.prev;
    this.size--;
  }
  removeTail(): LFUNode | null {
    if (this.size === 0) return null;
    const t = this.tail.prev!;
    this.removeNode(t);
    return t;
  }
}

export class LFUCache {
  readonly capacity: number;
  private keyMap: Map<string, LFUNode> = new Map();
  private freqMap: Map<number, FreqList> = new Map();
  private minFreq = 0;
  hits = 0;
  misses = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  private getFreqList(freq: number): FreqList {
    if (!this.freqMap.has(freq)) {
      this.freqMap.set(freq, new FreqList());
    }
    return this.freqMap.get(freq)!;
  }

  private promote(node: LFUNode): void {
    const oldFreq = node.freq;
    const oldList = this.freqMap.get(oldFreq)!;
    oldList.removeNode(node);
    if (oldList.size === 0 && oldFreq === this.minFreq) {
      this.minFreq++;
    }
    node.freq++;
    const newList = this.getFreqList(node.freq);
    newList.addToHead(node);
  }

  get(key: string): unknown | undefined {
    const node = this.keyMap.get(key);
    if (!node) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    this.promote(node);
    return node.value;
  }

  set(key: string, value: unknown): string | null {
    if (this.capacity === 0) return null;
    let evictedKey: string | null = null;

    const existing = this.keyMap.get(key);
    if (existing) {
      existing.value = value;
      this.promote(existing);
    } else {
      if (this.keyMap.size >= this.capacity) {
        // evict from minFreq list's tail
        const minList = this.freqMap.get(this.minFreq);
        if (minList) {
          const evicted = minList.removeTail();
          if (evicted) {
            this.keyMap.delete(evicted.key);
            evictedKey = evicted.key;
          }
        }
      }
      const node = new LFUNode(key, value, 1);
      this.keyMap.set(key, node);
      const list = this.getFreqList(1);
      list.addToHead(node);
      this.minFreq = 1;
    }
    return evictedKey;
  }

  getEntries(): Array<{ key: string; value: unknown; freq: number }> {
    const result: Array<{ key: string; value: unknown; freq: number }> = [];
    // collect all keys sorted by freq desc, then recency
    const freqs = [...this.freqMap.keys()].sort((a, b) => b - a);
    for (const freq of freqs) {
      const list = this.freqMap.get(freq)!;
      let node = list.head.next;
      while (node && node !== list.tail) {
        result.push({ key: node.key, value: node.value, freq: node.freq });
        node = node.next;
      }
    }
    return result;
  }

  get size(): number {
    return this.keyMap.size;
  }
}
