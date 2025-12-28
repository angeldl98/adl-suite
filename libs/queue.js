"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InMemoryQueue = void 0;
const events_1 = require("events");
class InMemoryQueue extends events_1.EventEmitter {
    constructor() {
        super(...arguments);
        this.items = [];
    }
    enqueue(item) {
        this.items.push(item);
        this.emit('enqueue', item);
    }
    dequeue() {
        const item = this.items.shift();
        if (item)
            this.emit('dequeue', item);
        return item;
    }
    snapshot() {
        return [...this.items];
    }
}
exports.InMemoryQueue = InMemoryQueue;
