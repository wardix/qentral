import type { Worker } from "bullmq";
import { startWorkers, stopWorkers, getActiveWorkers } from "./workers";
import { logger } from "./shared/logger";

const workerLogger = logger.child({ component: "worker-engine" });

let isShuttingDown = false;
let listenersAttached = false;

export async function gracefulShutdown(signal: string, shouldExit = true): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  workerLogger.info("Shutdown signal received", { signal });
  await stopWorkers();
  workerLogger.info("All workers stopped cleanly", { signal });

  isShuttingDown = false;
  if (shouldExit) {
    process.exit(0);
  }
}

export function attachSignalListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
}

export function attachWorkerListeners(workers: Worker[]): void {
  for (const worker of workers) {
    const queueLogger = workerLogger.child({ queueName: worker.name });

    worker.on("active", (job) => {
      queueLogger.info("Job started", { jobId: job.id, jobName: job.name });
    });
    worker.on("completed", (job, result) => {
      queueLogger.info("Job completed", { jobId: job.id, jobName: job.name, result });
    });
    worker.on("failed", (job, err) => {
      queueLogger.error("Job failed", {
        jobId: job?.id,
        jobName: job?.name,
        error: err.message,
      });
    });
    worker.on("error", (err) => {
      queueLogger.error("Worker error", { error: err.message });
    });
  }
}

// Auto-start when executed as CLI entrypoint
if (import.meta.main) {
  attachSignalListeners();
  workerLogger.info("Starting workers");
  const workers = startWorkers();
  attachWorkerListeners(workers);
  workerLogger.info("Workers active and listening for jobs", { count: workers.length });
}

export { startWorkers, stopWorkers, getActiveWorkers };
