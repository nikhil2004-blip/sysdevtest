/**
 * Hand-rolled in-process pub/sub message queue broker.
 * Topics with append-only logs, consumer groups with offsets.
 * NO Kafka, NO RabbitMQ, NO Redis — pure in-process.
 */

import { WebSocket } from 'ws';

export interface Message {
  offset: number;
  payload: unknown;
  ts: number;
}

export interface ConsumerGroup {
  groupId: string;
  offset: number; // committed offset (next message to deliver)
}

export interface Topic {
  name: string;
  log: Message[];
  consumerGroups: Map<string, ConsumerGroup>;
  // Subscriber sockets: Map<groupId, WebSocket>
  subscribers: Map<string, WebSocket>;
}

export class MessageBroker {
  private topics: Map<string, Topic> = new Map();

  private ensureTopic(topicName: string): Topic {
    if (!this.topics.has(topicName)) {
      this.topics.set(topicName, {
        name: topicName,
        log: [],
        consumerGroups: new Map(),
        subscribers: new Map(),
      });
    }
    return this.topics.get(topicName)!;
  }

  /** Publish a message to a topic */
  publish(topicName: string, payload: unknown): Message {
    const topic = this.ensureTopic(topicName);
    const msg: Message = {
      offset: topic.log.length,
      payload,
      ts: Date.now(),
    };
    topic.log.push(msg);

    // Push to all consumer group subscribers that are behind
    for (const [groupId, group] of topic.consumerGroups) {
      const sub = topic.subscribers.get(groupId);
      if (sub && sub.readyState === WebSocket.OPEN && group.offset <= msg.offset) {
        this.deliverMessage(sub, topicName, groupId, msg);
      }
    }

    return msg;
  }

  private deliverMessage(ws: WebSocket, topic: string, groupId: string, msg: Message): void {
    try {
      ws.send(JSON.stringify({
        type: 'consume',
        topic,
        groupId,
        offset: msg.offset,
        payload: msg.payload,
      }));
    } catch {
      // ignore closed socket errors
    }
  }

  /** Subscribe a WebSocket client to a topic as a consumer group */
  subscribe(topicName: string, groupId: string, ws: WebSocket): void {
    const topic = this.ensureTopic(topicName);

    // Register consumer group if not exists
    if (!topic.consumerGroups.has(groupId)) {
      topic.consumerGroups.set(groupId, { groupId, offset: 0 });
    }

    topic.subscribers.set(groupId, ws);
    const group = topic.consumerGroups.get(groupId)!;

    // Deliver any pending messages from current offset
    for (let i = group.offset; i < topic.log.length; i++) {
      this.deliverMessage(ws, topicName, groupId, topic.log[i]);
    }
  }

  /** Acknowledge a message (advance committed offset) */
  ack(topicName: string, groupId: string, offset: number): boolean {
    const topic = this.topics.get(topicName);
    if (!topic) return false;
    const group = topic.consumerGroups.get(groupId);
    if (!group) return false;
    // Only advance if ack offset >= current (no rollback from stale acks)
    if (offset >= group.offset) {
      group.offset = offset + 1;
      return true;
    }
    return false;
  }

  /** Unsubscribe a socket */
  unsubscribe(ws: WebSocket): void {
    for (const topic of this.topics.values()) {
      for (const [groupId, sub] of topic.subscribers) {
        if (sub === ws) {
          topic.subscribers.delete(groupId);
        }
      }
    }
  }

  getTopicState(): Array<{
    name: string;
    logLength: number;
    consumerGroups: Array<{ groupId: string; offset: number; lag: number }>;
  }> {
    return [...this.topics.values()].map(topic => ({
      name: topic.name,
      logLength: topic.log.length,
      consumerGroups: [...topic.consumerGroups.values()].map(g => ({
        groupId: g.groupId,
        offset: g.offset,
        lag: topic.log.length - g.offset,
      })),
    }));
  }

  getTopicNames(): string[] {
    return [...this.topics.keys()];
  }

  getLog(topicName: string, fromOffset = 0, limit = 50): Message[] {
    const topic = this.topics.get(topicName);
    if (!topic) return [];
    return topic.log.slice(fromOffset, fromOffset + limit);
  }

  createTopic(name: string): void {
    this.ensureTopic(name);
  }
}

export const broker = new MessageBroker();

// Initialize some default topics
broker.createTopic('events');
broker.createTopic('orders');
broker.createTopic('logs');
