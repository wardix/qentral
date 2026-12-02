import { describe, it, expect, mock, beforeEach, afterEach } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  mikrotikGraphsSyncProcessor,
  createMikrotikGraphsSyncWorker,
  MIKROTIK_GRAPHS_SYNC_QUEUE_NAME,
} from "../../src/workers/mikrotik-graphs-sync.worker";
import {
  initMikroTikRouters,
  getCachedMikroTikRouters,
  setCachedMikroTikRouters,
  resetMikroTikRoutersCache,
  type MikroTikRouterConfig,
} from "../../src/config/mikrotik-routers";
import { env } from "../../src/config/env";

describe("MikroTik Graphs Sync Worker & Router Config", () => {
  const originalFetch = globalThis.fetch;
  let tempDir: string | null = null;

  const sampleRouters: MikroTikRouterConfig[] = [
    {
      name: "gifn",
      zabbixHost: "gifn",
      host: "https://gifn.example.com",
      user: "nismonitoring",
      pass: "secret-pass",
      graphPrefix: "m",
    },
    {
      name: "cndc",
      zabbixHost: "ro.cndc-interface",
      host: "https://cndc.example.com",
      user: "nismonitoring",
      pass: "secret-pass",
      graphPrefix: "m",
    },
  ];

  beforeEach(() => {
    setCachedMikroTikRouters(sampleRouters);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetMikroTikRoutersCache();
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  describe("Startup Router Config Caching (Option 1)", () => {
    it("should read routers.json once at startup and keep cached values even if file changes on disk", () => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "qentral-routers-"));
      const configFile = path.join(tempDir, "routers.json");

      fs.writeFileSync(
        configFile,
        JSON.stringify([
          {
            name: "gifn",
            host: "https://gifn.example.com",
            user: "nismonitoring",
            pass: "initial-pass",
            graphPrefix: "m",
          },
        ])
      );

      const loaded = initMikroTikRouters(configFile);
      expect(loaded).toHaveLength(1);
      expect(loaded![0]!.pass).toBe("initial-pass");

      // Simulate updating routers.json on disk after startup
      fs.writeFileSync(
        configFile,
        JSON.stringify([
          {
            name: "gifn",
            host: "https://gifn.example.com",
            user: "nismonitoring",
            pass: "updated-pass",
            graphPrefix: "m",
          },
          {
            name: "mcp",
            host: "https://mcp.example.com",
            user: "nismonitoring",
            pass: "updated-pass",
          },
        ])
      );

      // Cached routers must still reflect startup state (not re-read on every access)
      const cached = getCachedMikroTikRouters();
      expect(cached).toHaveLength(1);
      expect(cached![0]!.pass).toBe("initial-pass");
    });

    it("should cache null without crashing when routers.json does not exist at startup", () => {
      const missingPath = path.join(os.tmpdir(), "non-existent-routers-12345.json");
      const loaded = initMikroTikRouters(missingPath);
      expect(loaded).toBeNull();
      expect(getCachedMikroTikRouters()).toBeNull();
    });

    it("should throw error at startup if routers.json exists with invalid structure", () => {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "qentral-routers-invalid-"));
      const configFile = path.join(tempDir, "routers.json");
      fs.writeFileSync(configFile, JSON.stringify([{ name: "missing-creds" }]));

      expect(() => initMikroTikRouters(configFile)).toThrow();
    });
  });

  describe("Processor Execution", () => {
    it("Case 1 (Happy Path): should login Zabbix, fetch MikroTik PPPoE, search NIS IPs, match graphs, and sync batches", async () => {
      let zabbixLoginCalled = false;
      const ipSearchCalls: string[][] = [];
      const syncPayloads: any[] = [];

      globalThis.fetch = mock(async (url: any, init?: any) => {
        const urlStr = String(url);

        if (urlStr === env.ZABBIX_URL) {
          const body = JSON.parse(init?.body as string);
          if (body.method === "user.login") {
            zabbixLoginCalled = true;
            return new Response(
              JSON.stringify({ jsonrpc: "2.0", result: "zbx-token-1", id: body.id }),
              { status: 200 }
            );
          }
          if (body.method === "host.get") {
            const targetHost = body.params.filter.host[0];
            return new Response(
              JSON.stringify({
                jsonrpc: "2.0",
                result: [
                  {
                    hostid: targetHost === "gifn" ? "1001" : "1002",
                    host: targetHost,
                  },
                ],
                id: body.id,
              }),
              { status: 200 }
            );
          }
          if (body.method === "graph.get") {
            const hostId = body.params.hostids[0];
            if (hostId === "1001") {
              return new Response(
                JSON.stringify({
                  jsonrpc: "2.0",
                  result: [
                    { graphid: "501", name: "Traffic <pppoe-user1>" },
                    { graphid: "502", name: "Traffic <pppoe-unmatched-ip>" },
                  ],
                  id: body.id,
                }),
                { status: 200 }
              );
            }
            return new Response(
              JSON.stringify({
                jsonrpc: "2.0",
                result: [{ graphid: "601", name: "Traffic <pppoe-user2>" }],
                id: body.id,
              }),
              { status: 200 }
            );
          }
        }

        if (urlStr === "https://gifn.example.com/rest/ppp/active/print") {
          expect(init?.headers?.Authorization).toBe(
            `Basic ${Buffer.from("nismonitoring:secret-pass").toString("base64")}`
          );
          return new Response(
            JSON.stringify([
              { name: "user1", address: "10.10.1.1" },
              { name: "user-no-graph", address: "10.10.1.2" },
              { name: "unmatched-ip", address: "10.10.1.3" },
            ]),
            { status: 200 }
          );
        }

        if (urlStr === "https://cndc.example.com/rest/ppp/active/print") {
          return new Response(
            JSON.stringify([{ name: "user2", address: "10.20.1.1" }]),
            { status: 200 }
          );
        }

        if (urlStr === env.NIS_IP_SEARCH_URL) {
          expect(init?.headers?.Authorization).toBe(`Bearer ${env.NIS_TOKEN}`);
          const body = JSON.parse(init?.body as string);
          ipSearchCalls.push(body.ips);

          const results = [];
          if (body.ips.includes("10.10.1.1")) {
            results.push({ subscriber_id: 1111, subscriber_name: "user1", ip: "10.10.1.1" });
          }
          if (body.ips.includes("10.10.1.2")) {
            results.push({ subscriber_id: 2222, subscriber_name: "user-no-graph", ip: "10.10.1.2" });
          }
          if (body.ips.includes("10.20.1.1")) {
            results.push({ subscriber_id: 3333, subscriber_name: "user2", ip: "10.20.1.1" });
          }
          return new Response(JSON.stringify({ results }), { status: 200 });
        }

        if (urlStr === env.NIS_GRAPH_SYNC_URL) {
          expect(init?.headers?.Authorization).toBe(`Bearer ${env.NIS_TOKEN}`);
          const body = JSON.parse(init?.body as string);
          syncPayloads.push(body);
          return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
        }

        return new Response("Not Found", { status: 404 });
      }) as any;

      const updateProgressMock = mock(async (_p: number) => {});
      const logMock = mock(async (_msg: string) => {});

      const result = await mikrotikGraphsSyncProcessor({
        id: "mk-job-1",
        name: "sync-mikrotik-graphs",
        data: { updatedBy: "0200306" },
        updateProgress: updateProgressMock,
        log: logMock,
      } as any);

      expect(zabbixLoginCalled).toBe(true);
      expect(ipSearchCalls.length).toBe(2);
      expect(syncPayloads).toHaveLength(2);

      const allSubmitted = syncPayloads.flatMap((p) => p.data);
      expect(allSubmitted).toEqual([
        {
          subscriber_id: "1111",
          graph_id: "m501",
          order_no: 0,
          title: "Traffic PPPoE",
        },
        {
          subscriber_id: "3333",
          graph_id: "m601",
          order_no: 0,
          title: "Traffic PPPoE",
        },
      ]);
      expect(syncPayloads[0].updated_by).toBe("0200306");

      expect(result.success).toBe(true);
      expect(result.totalRouters).toBe(2);
      expect(result.totalSubmittedGraphs).toBe(2);
      expect(result.results[0]).toEqual({
        router: "gifn",
        hostid: "1001",
        totalActivePppoe: 3,
        matchedGraphs: 2,
        matchedSubscribers: 2,
        submittedGraphs: 1,
        syncBatches: 1,
      });
      expect(result.results[1]).toEqual({
        router: "cndc",
        hostid: "1002",
        totalActivePppoe: 1,
        matchedGraphs: 1,
        matchedSubscribers: 1,
        submittedGraphs: 1,
        syncBatches: 1,
      });

      const lastProgress = updateProgressMock.mock.calls.at(-1)?.[0];
      expect(lastProgress).toBe(100);
    });

    it("Case 2 (Router Filter): should filter routers when job.data.routers is provided", async () => {
      const requestedUrls: string[] = [];

      globalThis.fetch = mock(async (url: any, init?: any) => {
        const urlStr = String(url);
        requestedUrls.push(urlStr);

        if (urlStr === env.ZABBIX_URL) {
          const body = JSON.parse(init?.body as string);
          if (body.method === "user.login") {
            return new Response(JSON.stringify({ jsonrpc: "2.0", result: "tok", id: body.id }), {
              status: 200,
            });
          }
          if (body.method === "host.get") {
            return new Response(
              JSON.stringify({ jsonrpc: "2.0", result: [{ hostid: "1002", host: "ro.cndc-interface" }], id: body.id }),
              { status: 200 }
            );
          }
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: [], id: body.id }), {
            status: 200,
          });
        }
        if (urlStr === "https://cndc.example.com/rest/ppp/active/print") {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response("Not found", { status: 404 });
      }) as any;

      const result = await mikrotikGraphsSyncProcessor({
        id: "mk-job-2",
        name: "sync-mikrotik-graphs",
        data: { routers: ["cndc"] },
        updateProgress: mock(async () => {}),
        log: mock(async () => {}),
      } as any);

      expect(result.totalRouters).toBe(1);
      expect(result.results[0]!.router).toBe("cndc");
      expect(requestedUrls).not.toContain("https://gifn.example.com/rest/ppp/active/print");
    });

    it("Case 3 (Partial Router Failure): should succeed when one router fails and another succeeds", async () => {
      globalThis.fetch = mock(async (url: any, init?: any) => {
        const urlStr = String(url);
        if (urlStr === env.ZABBIX_URL) {
          const body = JSON.parse(init?.body as string);
          if (body.method === "user.login") {
            return new Response(JSON.stringify({ jsonrpc: "2.0", result: "tok", id: body.id }), {
              status: 200,
            });
          }
          if (body.method === "host.get") {
            const targetHost = body.params.filter.host[0];
            if (targetHost === "gifn") {
              return new Response(JSON.stringify({ jsonrpc: "2.0", result: [], id: body.id }), {
                status: 200,
              });
            }
            return new Response(
              JSON.stringify({
                jsonrpc: "2.0",
                result: [{ hostid: "1002", host: targetHost }],
                id: body.id,
              }),
              { status: 200 }
            );
          }
          return new Response(JSON.stringify({ jsonrpc: "2.0", result: [], id: body.id }), {
            status: 200,
          });
        }
        if (urlStr.includes("/rest/ppp/active/print")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response("Not found", { status: 404 });
      }) as any;

      const result = await mikrotikGraphsSyncProcessor({
        id: "mk-job-3",
        name: "sync-mikrotik-graphs",
        data: {},
        updateProgress: mock(async () => {}),
        log: mock(async () => {}),
      } as any);

      expect(result.success).toBe(true);
      expect(result.results[0]!.error).toContain("tidak ditemukan di Zabbix");
      expect(result.results[1]!.error).toBeUndefined();
    });

    it("Case 4 (Unhappy Path - Missing Config): should throw when routers config is not loaded", async () => {
      setCachedMikroTikRouters(null);

      await expect(
        mikrotikGraphsSyncProcessor({
          id: "mk-job-4",
          name: "sync-mikrotik-graphs",
          data: {},
          updateProgress: mock(async () => {}),
          log: mock(async () => {}),
        } as any)
      ).rejects.toThrow("Konfigurasi router MikroTik");
    });

    it("Case 5 (Unhappy Path - All Routers Failed / Zabbix Login Error): should throw for retry", async () => {
      globalThis.fetch = mock(async () => {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32602, message: "Login failed", data: "Bad credentials" },
            id: 1,
          }),
          { status: 200 }
        );
      }) as any;

      await expect(
        mikrotikGraphsSyncProcessor({
          id: "mk-job-5",
          name: "sync-mikrotik-graphs",
          data: {},
          updateProgress: mock(async () => {}),
          log: mock(async () => {}),
        } as any)
      ).rejects.toThrow("Zabbix API Error");
    });

    it("Case 6 (Worker Lifecycle): should create a BullMQ Worker listening to mikrotik-graphs-sync-queue", async () => {
      const worker = createMikrotikGraphsSyncWorker();
      expect(worker).toBeDefined();
      expect(worker.name).toBe(MIKROTIK_GRAPHS_SYNC_QUEUE_NAME);
      await worker.close();
    });
  });
});
