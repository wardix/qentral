import { describe, it, expect, spyOn, afterEach } from "bun:test";
import { logger } from "../../src/shared/logger";

describe("Structured JSON Logger", () => {
  let logSpy: ReturnType<typeof spyOn> | null = null;
  let errorSpy: ReturnType<typeof spyOn> | null = null;

  afterEach(() => {
    logSpy?.mockRestore();
    errorSpy?.mockRestore();
  });

  it("should emit valid JSON with level, timestamp, msg, and structured context", () => {
    const captured: string[] = [];
    logSpy = spyOn(console, "log").mockImplementation((...args: any[]) => {
      captured.push(String(args[0]));
    });

    logger.info("Job completed", { queueName: "email-queue", jobId: "job-42" });

    expect(captured.length).toBe(1);
    const parsed = JSON.parse(captured[0]!);
    expect(parsed.level).toBe("info");
    expect(parsed.msg).toBe("Job completed");
    expect(parsed.queueName).toBe("email-queue");
    expect(parsed.jobId).toBe("job-42");
    expect(parsed.timestamp).toBeDefined();
  });

  it("should support child logger with default context and error logging", () => {
    const captured: string[] = [];
    errorSpy = spyOn(console, "error").mockImplementation((...args: any[]) => {
      captured.push(String(args[0]));
    });

    const child = logger.child({ component: "worker", queueName: "email-queue" });
    child.error("Worker error", { error: "Redis down" });

    expect(captured.length).toBe(1);
    const parsed = JSON.parse(captured[0]!);
    expect(parsed.level).toBe("error");
    expect(parsed.component).toBe("worker");
    expect(parsed.queueName).toBe("email-queue");
    expect(parsed.error).toBe("Redis down");
  });
});
