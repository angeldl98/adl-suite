import { EventEmitter } from 'events';

export type QueueItem<T = any> = T & { id: string; createdAt: number };

export class InMemoryQueue<T = any> extends EventEmitter {
  private items: QueueItem<T>[] = [];

  enqueue(item: QueueItem<T>) {
    this.items.push(item);
    this.emit('enqueue', item);
  }

  dequeue(): QueueItem<T> | undefined {
    const item = this.items.shift();
    if (item) this.emit('dequeue', item);
    return item;
  }

  snapshot() {
    return [...this.items];
  }
}
