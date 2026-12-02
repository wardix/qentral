import { createRequire } from "node:module";
import type { ConnectionOptions, DefaultJobOptions } from "bullmq";
import type { RedisOptions } from "ioredis";
import Redis from "ioredis";
import { env } from "./env";

const require = createRequire(import.meta.url);

function createRedisMock(): Redis {
  const mod = require("ioredis-mock");
  const RedisMock = mod.default ?? mod;
  return new RedisMock() as unknown as Redis;
}

export const redisConnectionOptions: RedisOptions = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  db: env.REDIS_DB,
  maxRetriesPerRequest: null,
};

export function getDefaultRetentionOptions(): DefaultJobOptions {
  return {
    removeOnComplete: {
      count: env.JOB_RETENTION_COMPLETED_COUNT,
    },
    removeOnFail: {
      count: env.JOB_RETENTION_FAILED_COUNT,
    },
  };
}

export function getRedisConnection(): ConnectionOptions {
  if (process.env.NODE_ENV === "test" && !process.env.USE_REAL_REDIS) {
    return createRedisMock() as unknown as ConnectionOptions;
  }
  return redisConnectionOptions as ConnectionOptions;
}

export function createRedisClient(overrides?: Partial<RedisOptions>): Redis {
  if (process.env.NODE_ENV === "test" && !process.env.USE_REAL_REDIS) {
    return createRedisMock();
  }
  return new Redis({
    ...redisConnectionOptions,
    ...overrides,
    maxRetriesPerRequest: null,
  });
}
