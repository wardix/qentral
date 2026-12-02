import fs from "node:fs";
import path from "node:path";
import { env } from "./env";

export interface MikroTikRouterConfig {
  name: string;
  host: string;
  user: string;
  pass: string;
  graphPrefix?: string;
  zabbixHost?: string;
}

let cachedRouters: MikroTikRouterConfig[] | null = null;
let cacheInitialized = false;

/**
 * Validasi struktur array konfigurasi router MikroTik dari routers.json.
 */
export function parseMikroTikRouters(raw: unknown): MikroTikRouterConfig[] {
  if (!Array.isArray(raw)) {
    throw new Error("Konfigurasi router MikroTik harus berupa JSON array.");
  }

  return raw.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Entri router pada indeks ${idx} harus berupa object.`);
    }

    const record = item as Record<string, unknown>;
    const requiredFields = ["name", "host", "user", "pass"] as const;
    for (const field of requiredFields) {
      if (typeof record[field] !== "string" || record[field].trim() === "") {
        throw new Error(
          `Entri router pada indeks ${idx} wajib memiliki field '${field}' berupa string non-kosong.`
        );
      }
    }

    if (record.graphPrefix !== undefined && typeof record.graphPrefix !== "string") {
      throw new Error(`Field 'graphPrefix' pada router '${record.name}' harus berupa string.`);
    }
    if (record.zabbixHost !== undefined && typeof record.zabbixHost !== "string") {
      throw new Error(`Field 'zabbixHost' pada router '${record.name}' harus berupa string.`);
    }

    return {
      name: (record.name as string).trim(),
      host: (record.host as string).trim().replace(/\/+$/, ""),
      user: record.user as string,
      pass: record.pass as string,
      graphPrefix: record.graphPrefix as string | undefined,
      zabbixHost: record.zabbixHost
        ? (record.zabbixHost as string).trim()
        : undefined,
    };
  });
}

/**
 * Membaca dan memvalidasi file routers.json secara sinkron saat startup.
 * Mengembalikan null apabila file tidak ditemukan.
 */
export function initMikroTikRouters(
  configPath: string = env.MIKROTIK_ROUTERS_CONFIG_PATH
): MikroTikRouterConfig[] | null {
  const resolvedPath = path.isAbsolute(configPath)
    ? configPath
    : path.resolve(process.cwd(), configPath);

  if (!fs.existsSync(resolvedPath)) {
    cachedRouters = null;
    cacheInitialized = true;
    return null;
  }

  const content = fs.readFileSync(resolvedPath, "utf-8");
  const parsedJson = JSON.parse(content) as unknown;
  cachedRouters = parseMikroTikRouters(parsedJson);
  cacheInitialized = true;
  return cachedRouters;
}

/**
 * Mengambil konfigurasi router yang sudah di-cache saat startup.
 * Tidak membaca ulang disk setelah startup selesai.
 */
export function getCachedMikroTikRouters(): MikroTikRouterConfig[] | null {
  if (!cacheInitialized) {
    return initMikroTikRouters();
  }
  return cachedRouters;
}

/**
 * Helper untuk unit test menyuntikkan daftar router ke cache.
 */
export function setCachedMikroTikRouters(routers: MikroTikRouterConfig[] | null): void {
  cachedRouters = routers;
  cacheInitialized = true;
}

/**
 * Helper untuk unit test mereset state cache.
 */
export function resetMikroTikRoutersCache(): void {
  cachedRouters = null;
  cacheInitialized = false;
}
