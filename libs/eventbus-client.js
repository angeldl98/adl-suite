"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publishEvent = publishEvent;
exports.subscribeToTopics = subscribeToTopics;
exports.pollEvents = pollEvents;
exports.ackEvent = ackEvent;
const axios_1 = __importDefault(require("axios"));
const BASE = process.env.EVENTBUS_URL || 'http://core-eventbus:4212';
const client = axios_1.default.create({ baseURL: BASE, timeout: 5000 });
async function publishEvent(topic, type, payload, meta, source = 'unknown') {
    const res = await client.post('/event/publish', { topic, type, payload, meta, source });
    return res.data;
}
async function subscribeToTopics(service, group, topics) {
    const res = await client.post('/event/subscribe', { service, group, topics });
    return res.data;
}
async function pollEvents(service, group, topics, options) {
    const res = await client.post('/event/poll', { service, group, topics, ...options });
    return res.data?.events || [];
}
async function ackEvent(topic, group, id, moveToDlq = false, reason) {
    const res = await client.post('/event/ack', { topic, group, id, moveToDlq, reason });
    return res.data;
}
