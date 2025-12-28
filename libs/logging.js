"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLogger = createLogger;
const winston_1 = __importDefault(require("winston"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
function createLogger(serviceName) {
    const logDir = '/opt/adl-suite/logs/service-logs';
    try {
        fs_1.default.mkdirSync(logDir, { recursive: true });
    }
    catch (e) { /* ignore */ }
    return winston_1.default.createLogger({
        level: process.env.LOG_LEVEL || 'info',
        defaultMeta: { service: serviceName },
        format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.errors({ stack: true }), winston_1.default.format.json()),
        transports: [
            new winston_1.default.transports.Console(),
            new winston_1.default.transports.File({ filename: path_1.default.join(logDir, `${serviceName}.log`), maxsize: 5 * 1024 * 1024, maxFiles: 3 })
        ]
    });
}
