import { Queue, type DefaultJobOptions, type QueueOptions } from "bullmq";
import { getRedisConnection, getDefaultRetentionOptions } from "../config/redis";

export const DEFAULT_RETRY_OPTIONS: DefaultJobOptions = {
  attempts: 3,
  backoff: {
    type: "exponential",
    delay: 2000,
  },
};

const queueRegistry = new Map<string, Queue>();
const registryListeners = new Set<() => void>();

function notifyRegistryChange(): void {
  for (const listener of registryListeners) {
    listener();
  }
}

export function onRegistryChange(listener: () => void): () => void {
  registryListeners.add(listener);
  return () => {
    registryListeners.delete(listener);
  };
}

export function registerQueue(queue: Queue): Queue {
  const existing = queueRegistry.get(queue.name);
  queueRegistry.set(queue.name, queue);
  if (existing !== queue) {
    notifyRegistryChange();
  }
  return queue;
}

export function getQueueByName(name: string): Queue | undefined {
  return queueRegistry.get(name);
}

export function getAllQueues(): Queue[] {
  return Array.from(queueRegistry.values());
}

export function unregisterQueue(name: string): boolean {
  const deleted = queueRegistry.delete(name);
  if (deleted) {
    notifyRegistryChange();
  }
  return deleted;
}

export function createQueue(name: string, options?: Partial<QueueOptions>): Queue {
  const defaultOptions: QueueOptions = {
    connection: getRedisConnection() as any,
    defaultJobOptions: {
      ...DEFAULT_RETRY_OPTIONS,
      ...getDefaultRetentionOptions(),
    },
  };

  const mergedOptions: QueueOptions = {
    ...defaultOptions,
    ...options,
    defaultJobOptions: {
      ...defaultOptions.defaultJobOptions,
      ...options?.defaultJobOptions,
    },
  };

  const queue = new Queue(name, mergedOptions);
  return registerQueue(queue);
}

export function clearRegistry(): void {
  if (queueRegistry.size > 0) {
    queueRegistry.clear();
    notifyRegistryChange();
  }
}
