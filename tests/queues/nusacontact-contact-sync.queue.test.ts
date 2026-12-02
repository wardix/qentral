import { describe, it, expect, beforeEach } from "bun:test";
import {
  nusacontactContactSyncQueue,
  NUSACONTACT_CONTACT_SYNC_QUEUE_NAME,
} from "../../src/queues/nusacontact-contact-sync.queue";
import { getQueueByName, registerQueue } from "../../src/queues/registry";

describe("Nusacontact Contact Sync Queue Registration", () => {
  beforeEach(() => {
    registerQueue(nusacontactContactSyncQueue);
  });

  it("should export nusacontactContactSyncQueue with name nusacontact-contact-sync-queue", () => {
    expect(NUSACONTACT_CONTACT_SYNC_QUEUE_NAME).toBe("nusacontact-contact-sync-queue");
    expect(nusacontactContactSyncQueue).toBeDefined();
    expect(nusacontactContactSyncQueue.name).toBe("nusacontact-contact-sync-queue");
  });

  it("should be registered in the queue registry automatically", () => {
    const registered = getQueueByName("nusacontact-contact-sync-queue");
    expect(registered).toBeDefined();
    expect(registered?.name).toBe("nusacontact-contact-sync-queue");
  });

  it("should keep default retry policy (attempts: 3) for idempotent sync jobs", () => {
    expect(nusacontactContactSyncQueue.defaultJobOptions?.attempts).toBe(3);
  });
});
