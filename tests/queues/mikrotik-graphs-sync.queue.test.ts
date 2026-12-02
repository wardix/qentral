import { describe, it, expect, beforeEach } from "bun:test";
import {
  mikrotikGraphsSyncQueue,
  MIKROTIK_GRAPHS_SYNC_QUEUE_NAME,
} from "../../src/queues/mikrotik-graphs-sync.queue";
import { getQueueByName, registerQueue } from "../../src/queues/registry";

describe("MikroTik Graphs Sync Queue Registration", () => {
  beforeEach(() => {
    registerQueue(mikrotikGraphsSyncQueue);
  });

  it("should export mikrotikGraphsSyncQueue with name mikrotik-graphs-sync-queue", () => {
    expect(MIKROTIK_GRAPHS_SYNC_QUEUE_NAME).toBe("mikrotik-graphs-sync-queue");
    expect(mikrotikGraphsSyncQueue.name).toBe("mikrotik-graphs-sync-queue");
  });

  it("should be registered in the queue registry automatically", () => {
    const queue = getQueueByName(MIKROTIK_GRAPHS_SYNC_QUEUE_NAME);
    expect(queue).toBeDefined();
    expect(queue?.name).toBe("mikrotik-graphs-sync-queue");
  });

  it("should keep default retry policy (attempts: 3) for idempotent sync jobs", () => {
    expect(mikrotikGraphsSyncQueue.defaultJobOptions?.attempts).toBe(3);
  });
});
