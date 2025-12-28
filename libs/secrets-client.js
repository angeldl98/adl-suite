"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSecretsClient = createSecretsClient;
const axios_1 = __importDefault(require("axios"));
function createSecretsClient(baseURL = process.env.SECRETS_URL || 'http://core-secrets:4202') {
    const client = axios_1.default.create({ baseURL, timeout: 5000 });
    return {
        async get(key) {
            const res = await client.post('/get', { key });
            return res.data?.value;
        },
        async set(key, value) {
            await client.post('/set', { key, value });
        },
        async list() {
            const res = await client.get('/list');
            return res.data?.keys || [];
        }
    };
}
