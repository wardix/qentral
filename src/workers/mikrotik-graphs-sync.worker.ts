import { Worker, type Job, type WorkerOptions } from "bullmq";
import { getRedisConnection } from "../config/redis";
import { env } from "../config/env";
import {
  getCachedMikroTikRouters,
  initMikroTikRouters,
  type MikroTikRouterConfig,
} from "../config/mikrotik-routers";
import { MIKROTIK_GRAPHS_SYNC_QUEUE_NAME } from "../queues/mikrotik-graphs-sync.queue";
import type {
  MikrotikGraphsSyncJobData,
  MikrotikGraphsSyncJobResult,
  MikrotikRouterSyncResult,
} from "../shared/types";

export { MIKROTIK_GRAPHS_SYNC_QUEUE_NAME };

interface PppActiveSession {
  name: string;
  address: string;
}

interface ZabbixHost {
  hostid: string;
  host: string;
}

interface ZabbixGraph {
  graphid: string;
  name: string;
}

interface SubscriberInfo {
  subscriber_id: number;
  subscriber_name: string;
  ip: string;
}

interface SyncGraphItem {
  subscriber_id: string;
  graph_id: string;
  order_no: number;
  title: string;
}

interface ZabbixRPCResponse<T> {
  jsonrpc: "2.0";
  result?: T;
  error?: {
    code?: number;
    message?: string;
    data?: string;
  };
  id: number;
}

const IP_BATCH_SIZE = 512;
const SYNC_BATCH_SIZE = 128;
const REQUEST_TIMEOUT_MS = 30000;

let rpcCounter = 1;

async function zabbixCall<T>(
  method: string,
  params: Record<string, unknown>,
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(env.ZABBIX_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      method,
      params,
      id: rpcCounter++,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Zabbix HTTP ${response.status}: ${await response.text()}`);
  }

  const data = (await response.json()) as ZabbixRPCResponse<T>;
  if (data.error) {
    throw new Error(
      `Zabbix API Error [${data.error.code ?? "unknown"}]: ${data.error.message} (${data.error.data})`
    );
  }

  if (data.result === undefined) {
    throw new Error("Zabbix API Error: Result is undefined");
  }

  return data.result;
}

async function getMikrotikPppoe(router: MikroTikRouterConfig): Promise<PppActiveSession[]> {
  const auth = Buffer.from(`${router.user}:${router.pass}`).toString("base64");

  const response = await fetch(`${router.host}/rest/ppp/active/print`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ".proplist": ["name", "address"],
      ".query": ["service=pppoe"],
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    tls: {
      rejectUnauthorized: false,
    },
  } as RequestInit);

  if (!response.ok) {
    throw new Error(`MikroTik HTTP ${response.status}: ${await response.text()}`);
  }

  return (await response.json()) as PppActiveSession[];
}

async function lookupSubscribersByIp(ips: string[]): Promise<Map<string, SubscriberInfo>> {
  const uniqueIps = Array.from(new Set(ips.filter(Boolean)));
  const subscriberMap = new Map<string, SubscriberInfo>();

  for (let i = 0; i < uniqueIps.length; i += IP_BATCH_SIZE) {
    const batch = uniqueIps.slice(i, i + IP_BATCH_SIZE);
    const response = await fetch(env.NIS_IP_SEARCH_URL, {
      method: "POST",
      headers: {
        accept: "*/*",
        Authorization: `Bearer ${env.NIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ips: batch }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`NIS IP Search HTTP ${response.status}: ${await response.text()}`);
    }

    const data = (await response.json()) as { results?: SubscriberInfo[] };
    for (const sub of data.results ?? []) {
      subscriberMap.set(sub.ip, sub);
    }
  }

  return subscriberMap;
}

async function submitSyncGraphs(items: SyncGraphItem[], updatedBy: string): Promise<number> {
  let batches = 0;
  for (let i = 0; i < items.length; i += SYNC_BATCH_SIZE) {
    const batch = items.slice(i, i + SYNC_BATCH_SIZE);
    const payload: Record<string, unknown> = {
      data: batch,
    };
    if (updatedBy) {
      payload.updated_by = updatedBy;
    }

    const response = await fetch(env.NIS_GRAPH_SYNC_URL, {
      method: "POST",
      headers: {
        accept: "*/*",
        Authorization: `Bearer ${env.NIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`NIS Sync Graphs HTTP ${response.status}: ${await response.text()}`);
    }

    batches++;
  }
  return batches;
}

async function syncRouter(
  router: MikroTikRouterConfig,
  zabbixToken: string,
  options: { prefixOverride?: string; updatedBy: string }
): Promise<MikrotikRouterSyncResult> {
  const zabbixHostName = router.zabbixHost ?? router.name;

  try {
    const [sessions, hosts] = await Promise.all([
      getMikrotikPppoe(router),
      zabbixCall<ZabbixHost[]>(
        "host.get",
        {
          output: ["hostid", "host"],
          filter: { host: [zabbixHostName] },
        },
        zabbixToken
      ),
    ]);

    const host = hosts[0];
    if (!host) {
      return {
        router: router.name,
        hostid: null,
        totalActivePppoe: sessions.length,
        matchedGraphs: 0,
        matchedSubscribers: 0,
        submittedGraphs: 0,
        syncBatches: 0,
        error: `Host '${zabbixHostName}' tidak ditemukan di Zabbix`,
      };
    }

    const [graphs, subscriberMap] = await Promise.all([
      zabbixCall<ZabbixGraph[]>(
        "graph.get",
        {
          output: ["graphid", "name"],
          hostids: [host.hostid],
          search: { name: "Traffic <pppoe-" },
        },
        zabbixToken
      ),
      lookupSubscribersByIp(sessions.map((s) => s.address)),
    ]);

    const graphMap = new Map<string, ZabbixGraph>();
    for (const graph of graphs) {
      graphMap.set(graph.name, graph);
    }

    let matchedGraphs = 0;
    let matchedSubscribers = 0;
    const prefix = options.prefixOverride ?? router.graphPrefix ?? env.MIKROTIK_GRAPH_ID_PREFIX;
    const syncItems: SyncGraphItem[] = [];

    for (const session of sessions) {
      const graph = graphMap.get(`Traffic <pppoe-${session.name}>`);
      const subscriber = subscriberMap.get(session.address);

      if (graph) matchedGraphs++;
      if (subscriber) matchedSubscribers++;

      if (graph && subscriber) {
        syncItems.push({
          subscriber_id: String(subscriber.subscriber_id),
          graph_id: `${prefix}${graph.graphid}`,
          order_no: 0,
          title: "Traffic PPPoE",
        });
      }
    }

    const syncBatches = await submitSyncGraphs(syncItems, options.updatedBy);

    return {
      router: router.name,
      hostid: host.hostid,
      totalActivePppoe: sessions.length,
      matchedGraphs,
      matchedSubscribers,
      submittedGraphs: syncItems.length,
      syncBatches,
    };
  } catch (err) {
    return {
      router: router.name,
      hostid: null,
      totalActivePppoe: 0,
      matchedGraphs: 0,
      matchedSubscribers: 0,
      submittedGraphs: 0,
      syncBatches: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function mikrotikGraphsSyncProcessor(
  job: Job<MikrotikGraphsSyncJobData, MikrotikGraphsSyncJobResult>
): Promise<MikrotikGraphsSyncJobResult> {
  await job.updateProgress(5);
  await job.log("[Worker] Memulai sinkronisasi grafik PPPoE MikroTik ke NIS...");

  const allRouters = getCachedMikroTikRouters();
  if (!allRouters || allRouters.length === 0) {
    throw new Error(
      `Konfigurasi router MikroTik belum dimuat atau kosong (path: '${env.MIKROTIK_ROUTERS_CONFIG_PATH}'). Pastikan routers.json tersedia saat startup.`
    );
  }

  let targetRouters = allRouters;
  const filterNames =
    job.data?.routers && job.data.routers.length > 0
      ? job.data.routers
      : job.data?.router
        ? [job.data.router]
        : null;

  if (filterNames) {
    const allowedSet = new Set(filterNames.map((n) => n.trim()));
    targetRouters = allRouters.filter((r) => allowedSet.has(r.name));
  }

  if (targetRouters.length === 0) {
    await job.log("[Worker] Tidak ada router yang cocok dengan filter job. Melewati proses.");
    await job.updateProgress(100);
    return {
      success: true,
      totalRouters: 0,
      totalSubmittedGraphs: 0,
      results: [],
      message: "Tidak ada router yang cocok dengan filter.",
      syncedAt: new Date().toISOString(),
    };
  }

  await job.updateProgress(15);
  await job.log("[Worker] Melakukan autentikasi ke Zabbix server...");
  const zabbixToken = await zabbixCall<string>("user.login", {
    username: env.ZABBIX_USERNAME,
    password: env.ZABBIX_PASSWORD,
  });
  await job.log(`[Worker] Login Zabbix berhasil. Memproses ${targetRouters.length} router...`);
  await job.updateProgress(30);

  const prefixOverride = job.data?.graphIdPrefix ?? job.data?.graph_id_prefix;
  const updatedBy = job.data?.updatedBy ?? job.data?.updated_by ?? env.MIKROTIK_SYNC_UPDATED_BY;

  const results = await Promise.all(
    targetRouters.map((router) =>
      syncRouter(router, zabbixToken, { prefixOverride, updatedBy })
    )
  );

  for (const res of results) {
    if (res.error) {
      await job.log(`[Worker] Router '${res.router}' gagal: ${res.error}`);
    } else {
      await job.log(
        `[Worker] Router '${res.router}': PPPoE=${res.totalActivePppoe}, Graphs=${res.matchedGraphs}, Subscribers=${res.matchedSubscribers}, Submitted=${res.submittedGraphs}`
      );
    }
  }

  const failedResults = results.filter((r) => Boolean(r.error));
  if (failedResults.length === results.length) {
    throw new Error(
      `Semua router (${failedResults.length}) gagal disinkronkan: ${failedResults.map((r) => `${r.router}: ${r.error}`).join("; ")}`
    );
  }

  const totalSubmittedGraphs = results.reduce((sum, r) => sum + r.submittedGraphs, 0);
  await job.updateProgress(100);
  await job.log(
    `[Worker] Sinkronisasi selesai. Total ${totalSubmittedGraphs} grafik dikirim dari ${results.length} router.`
  );

  return {
    success: true,
    totalRouters: results.length,
    totalSubmittedGraphs,
    results,
    syncedAt: new Date().toISOString(),
  };
}

export function createMikrotikGraphsSyncWorker(
  options?: Partial<WorkerOptions>
): Worker<MikrotikGraphsSyncJobData, MikrotikGraphsSyncJobResult> {
  const isTest = process.env.NODE_ENV === "test";
  if (!isTest) {
    // Pastikan routers.json dibaca sekali saat worker startup
    initMikroTikRouters();
  }

  return new Worker<MikrotikGraphsSyncJobData, MikrotikGraphsSyncJobResult>(
    MIKROTIK_GRAPHS_SYNC_QUEUE_NAME,
    mikrotikGraphsSyncProcessor,
    {
      connection: getRedisConnection() as any,
      concurrency: env.DEFAULT_WORKER_CONCURRENCY,
      autorun: isTest ? false : true,
      ...options,
    }
  );
}
