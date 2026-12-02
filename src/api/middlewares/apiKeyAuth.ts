import { timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { env } from "../../config/env";

export function safeCompareApiKey(provided: string, expected: string): boolean {
  if (!provided || !expected) {
    return false;
  }
  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(providedBuf, expectedBuf);
}

export const apiKeyAuth: MiddlewareHandler = async (c, next) => {
  const apiKey = c.req.header("x-api-key");

  if (!apiKey || !safeCompareApiKey(apiKey, env.API_KEY)) {
    return c.json(
      {
        error: "Unauthorized",
        message: "Header 'x-api-key' tidak valid atau tidak disertakan.",
      },
      401
    );
  }

  await next();
};

export default apiKeyAuth;
