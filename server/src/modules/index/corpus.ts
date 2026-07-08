import { Document } from './invertedIndex';

/** Generate 200 synthetic tech/CS documents at boot */
export function generateCorpus(): Document[] {
  const topics = [
    { title: 'Bloom Filters', body: 'A bloom filter is a space-efficient probabilistic data structure used to test whether an element is a member of a set. False positives are possible, but false negatives are not. It uses multiple hash functions and a bit array to achieve constant time operations.' },
    { title: 'LRU Cache Eviction', body: 'The Least Recently Used cache eviction policy removes the item that has not been accessed for the longest time. It uses a doubly linked list and hash map for O(1) operations. LRU caches are widely used in operating systems and databases.' },
    { title: 'Consistent Hashing', body: 'Consistent hashing distributes keys across nodes in a ring structure. Adding or removing a node only requires remapping a fraction of the keys. Virtual nodes improve load distribution across physical shards.' },
    { title: 'Rate Limiting with Token Bucket', body: 'Token bucket algorithm allows bursts while controlling long-term request rate. Tokens accumulate at a fixed rate and each request consumes one token. When tokens are exhausted, requests are rejected until refill.' },
    { title: 'Sliding Window Rate Limiting', body: 'Sliding window log tracks request timestamps in a window. Old entries are dropped as time advances. More accurate than fixed window counting but requires more memory per client.' },
    { title: 'Load Balancing Strategies', body: 'Round robin distributes requests equally across workers. Weighted round robin accounts for server capacity differences. Least connections routes to the server with fewest active connections for optimal resource use.' },
    { title: 'Inverted Index for Full Text Search', body: 'An inverted index maps terms to the documents containing them. Each term has a postings list of document IDs and term frequencies. TF-IDF scoring ranks documents by relevance. Used in Elasticsearch and Lucene.' },
    { title: 'Message Queue Architecture', body: 'Message queues decouple producers and consumers in distributed systems. Topics allow multiple consumer groups to read independently. Offset tracking enables at-least-once delivery semantics without data loss.' },
    { title: 'API Gateway Patterns', body: 'An API gateway is a single entry point for client requests. It handles authentication, rate limiting, and routing. The gateway pipeline applies middleware in order: auth, rate limit, then route to the appropriate service.' },
    { title: 'Reverse Proxy Design', body: 'A reverse proxy sits in front of servers and forwards client requests. It can perform load balancing, SSL termination, and path-based routing. Nginx is a popular reverse proxy used in production systems.' },
    { title: 'LFU Cache Algorithm', body: 'Least Frequently Used cache evicts the item accessed fewest times. It uses frequency buckets implemented as doubly linked lists. The minimum frequency pointer enables O(1) eviction without scanning all items.' },
    { title: 'TTL Cache Expiration', body: 'Time-to-live caches expire items after a configurable duration. Lazy expiration checks on access while active expiration sweeps periodically. The sweep interval trades CPU overhead against memory usage.' },
    { title: 'Lazy Loading Pagination', body: 'Lazy loading fetches data only when needed, reducing initial page load. Intersection observer triggers fetch when a sentinel element becomes visible. Cursor-based pagination is more efficient than offset pagination for large datasets.' },
    { title: 'Hash Functions and Collisions', body: 'FNV-1a, DJB2, and MurmurHash are popular non-cryptographic hash functions. Collisions occur when different inputs produce the same hash. The birthday paradox means collisions are more likely than intuition suggests for large datasets.' },
    { title: 'Distributed Systems CAP Theorem', body: 'The CAP theorem states that distributed systems can only guarantee two of three: consistency, availability, and partition tolerance. Most real systems choose partition tolerance and trade off between consistency and availability.' },
    { title: 'Database Indexing', body: 'Database indexes speed up query execution at the cost of write overhead. B-trees are the standard index structure in relational databases. Composite indexes must be designed carefully to match query patterns.' },
    { title: 'WebSocket Real-time Communication', body: 'WebSockets provide bidirectional full-duplex communication over a single TCP connection. Unlike HTTP polling, the server can push updates to clients. WebSockets are ideal for live dashboards, chat applications, and real-time gaming.' },
    { title: 'Memory-Efficient Data Structures', body: 'Space-efficient data structures trade accuracy for memory savings. Bloom filters, count-min sketch, and HyperLogLog are probabilistic structures. They enable approximate answers at very low memory cost for big data applications.' },
    { title: 'Event-Driven Architecture', body: 'Event-driven systems communicate through asynchronous events. Producers emit events without knowing who will consume them. This decoupling improves scalability and resilience in microservices architectures.' },
    { title: 'Circuit Breaker Pattern', body: 'The circuit breaker prevents cascading failures in distributed systems. It transitions between closed, open, and half-open states based on failure rates. When open, requests fail fast without calling the downstream service.' },
    { title: 'Pub-Sub Messaging', body: 'Publish-subscribe pattern allows many consumers to receive a producers messages. Topics act as channels where publishers send messages. Consumer groups enable independent processing of the same event stream.' },
    { title: 'Caching Strategies', body: 'Cache-aside, write-through, and write-back are common caching patterns. Read-through caches populate on miss automatically. Cache stampede occurs when many concurrent misses all hit the backend simultaneously.' },
    { title: 'Sharding and Partitioning', body: 'Horizontal partitioning splits data across multiple nodes by a shard key. Range-based sharding groups consecutive keys. Hash-based sharding distributes evenly but makes range queries harder to execute.' },
    { title: 'Service Mesh', body: 'A service mesh manages service-to-service communication in microservices. It handles retries, timeouts, circuit breaking, and observability as infrastructure. Envoy is the most popular service mesh data plane proxy.' },
    { title: 'Consensus Algorithms', body: 'Raft and Paxos are consensus algorithms for distributed agreement. Leader election ensures one node coordinates writes. Log replication ensures all nodes see the same sequence of operations in the same order.' },
    { title: 'Search Relevance Ranking', body: 'BM25 is the standard relevance ranking algorithm used in search engines. It improves on TF-IDF with document length normalization. Query expansion and semantic search can further improve recall for user queries.' },
    { title: 'Memory Management', body: 'Garbage collection automatically reclaims unused memory in managed languages. Reference counting tracks object lifetimes but cannot handle circular references. Generational garbage collection exploits the observation that most objects die young.' },
    { title: 'Network Protocols', body: 'TCP provides reliable ordered delivery through acknowledgments and retransmission. UDP is connectionless and faster but offers no reliability guarantees. QUIC combines low latency with reliability built on top of UDP.' },
    { title: 'Security and Authentication', body: 'JSON Web Tokens encode claims as signed JSON objects. JWT authentication is stateless and scales horizontally without shared session storage. Tokens should be short-lived and refreshed using a secure refresh token mechanism.' },
    { title: 'Microservices Architecture', body: 'Microservices decompose applications into small independent services. Each service owns its data and communicates through APIs or events. The benefits of independent deployment must be weighed against the complexity of distributed systems.' },
  ];

  const docs: Document[] = [];
  let id = 1;

  // Generate 200 docs by combining/extending the base topics
  for (let i = 0; i < 200; i++) {
    const base = topics[i % topics.length];
    const variation = i < topics.length ? 0 : Math.floor(i / topics.length);
    docs.push({
      id: id++,
      title: variation === 0 ? base.title : `${base.title} — Part ${variation + 1}`,
      body: variation === 0
        ? base.body
        : `${base.body} Further exploration of this topic reveals additional nuances related to performance optimization, scalability considerations, and real-world implementation challenges in production distributed systems. Variant ${variation}.`,
    });
  }

  return docs;
}
