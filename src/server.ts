import { Hono } from "hono";
import type Redis from "ioredis";
import api from "./api";
import { basicAuth } from "./api/middlewares/basicAuth";
import { serverAdapter, syncDashboardQueues } from "./dashboard";
import { env } from "./config/env";
import { createRedisClient } from "./config/redis";
import { logger } from "./shared/logger";
import "./queues";

// Sync registered queues once at startup
syncDashboardQueues();

let healthRedisClient: Redis | null = null;

function getHealthRedisClient(): Redis {
  if (!healthRedisClient) {
    // enableOfflineQueue: false makes PING fail fast while Redis is down instead of
    // queueing commands in memory on every /health request.
    healthRedisClient = createRedisClient({ connectTimeout: 2000, enableOfflineQueue: false });
    healthRedisClient.on("error", (err) => {
      logger.error("Redis health check client error", { component: "health", error: err.message });
    });
  }
  return healthRedisClient;
}

export async function defaultRedisHealthCheck(timeoutMs = 2000): Promise<boolean> {
  const client = getHealthRedisClient();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pingPromise = client.ping().then((res) => res === "PONG");
    const timeoutPromise = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    return await Promise.race([pingPromise, timeoutPromise]);
  } catch {
    return false;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

let healthCheckFn: () => Promise<boolean> = () => defaultRedisHealthCheck();

export function setHealthCheckFn(fn: () => Promise<boolean>): void {
  healthCheckFn = fn;
}

export function resetHealthCheckFn(): void {
  healthCheckFn = () => defaultRedisHealthCheck();
}

const app = new Hono();
(app as any).port = env.PORT;

if (import.meta.main) {
  logger.info("Qentral Web Engine started", { component: "server", port: env.PORT });
}

app.get("/health", async (c) => {
  const redisHealthy = await healthCheckFn();
  if (!redisHealthy) {
    return c.json(
      {
        status: "error",
        redis: "unavailable",
        timestamp: new Date().toISOString(),
      },
      503
    );
  }
  return c.json({
    status: "ok",
    redis: "ok",
    timestamp: new Date().toISOString(),
  });
});

app.get("/", (c) => {
  const accept = c.req.header("accept") || "";
  if (accept.includes("text/html")) {
    return c.redirect("/ui");
  }
  return c.json({
    name: "Qentral Job Queue Engine",
    status: "running",
    endpoints: {
      health: "/health",
      dashboard: "/ui",
      api: "/api/v1/jobs/:queueName",
    },
  });
});

// Protect /ui and /ui/* with Basic Auth
app.use("/ui", basicAuth);
app.use("/ui/*", basicAuth);

// Handle trailing slash redirect for /ui/
app.get("/ui/", (c) => c.redirect("/ui"));

// Mount Bull-Board UI dashboard
app.route("/ui", serverAdapter.registerPlugin());

// Mount API routes under /api/v1
app.route("/api/v1", api);

export default app;
