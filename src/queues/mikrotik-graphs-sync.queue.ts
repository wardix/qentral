import { createQueue } from "./registry";

export const MIKROTIK_GRAPHS_SYNC_QUEUE_NAME = "mikrotik-graphs-sync-queue";

export const mikrotikGraphsSyncQueue = createQueue(MIKROTIK_GRAPHS_SYNC_QUEUE_NAME);
