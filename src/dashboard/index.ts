import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { HonoAdapter } from "@bull-board/hono";
import { serveStatic } from "@hono/bun";
import { getAllQueues, onRegistryChange } from "../queues/registry";

export function setupBullBoard() {
  const serverAdapter = new HonoAdapter(serveStatic);
  serverAdapter.setBasePath("/ui");

  const bullBoard = createBullBoard({
    queues: getAllQueues().map((q) => new BullMQAdapter(q)),
    serverAdapter,
  });

  function syncDashboardQueues() {
    // replaceQueues (not setQueues) so queues removed from the registry also leave the dashboard.
    bullBoard.replaceQueues(getAllQueues().map((q) => new BullMQAdapter(q)));
  }

  onRegistryChange(syncDashboardQueues);

  return { serverAdapter, bullBoard, syncDashboardQueues };
}

export const { serverAdapter, bullBoard, syncDashboardQueues } = setupBullBoard();
