"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.client = exports.registry = void 0;
exports.metricsEndpoint = metricsEndpoint;
const prom_client_1 = __importDefault(require("prom-client"));
exports.client = prom_client_1.default;
const registry = new prom_client_1.default.Registry();
exports.registry = registry;
prom_client_1.default.collectDefaultMetrics({ register: registry });
function metricsEndpoint() {
    return async (_req, res) => {
        res.set('Content-Type', registry.contentType);
        res.send(await registry.metrics());
    };
}
