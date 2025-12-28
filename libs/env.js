"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getEnv = getEnv;
require("dotenv/config");
function getEnv(name, def) {
    const val = process.env[name] ?? def;
    if (val === undefined)
        throw new Error(`Missing env ${name}`);
    return val;
}
