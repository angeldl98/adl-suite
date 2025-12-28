export const serviceName = 'core-eventbus';
export const servicePort = Number(process.env.PORT) || 4212;
const redisPassword = process.env.REDIS_PASSWORD || 'adlredispass';
export const redisUrl = process.env.REDIS_URL || `redis://:${redisPassword}@adl-redis:6379`;
