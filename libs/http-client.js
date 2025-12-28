"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHttpClient = createHttpClient;
const axios_1 = __importDefault(require("axios"));
const retry_1 = require("./retry");
function createHttpClient(baseURL, defaultTimeoutMs = 8000) {
    const client = axios_1.default.create({ baseURL, timeout: defaultTimeoutMs });
    client.interceptors.response.use(res => res, async (error) => {
        if (error.response && error.response.status >= 500) {
            await (0, retry_1.withRetry)(async () => Promise.resolve(), { retries: 0 });
        }
        return Promise.reject(error);
    });
    return client;
}
