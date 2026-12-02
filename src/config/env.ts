export const DEFAULT_API_KEY = "ganti-dengan-kunci-rahasia-anda";
export const DEFAULT_DASHBOARD_USERNAME = "admin";
export const DEFAULT_DASHBOARD_PASSWORD = "adminpassword";

export interface EnvConfig {
  NODE_ENV: string;
  PORT: number;
  REDIS_HOST: string;
  REDIS_PORT: number;
  REDIS_PASSWORD?: string;
  REDIS_DB: number;
  API_KEY: string;
  DASHBOARD_USERNAME: string;
  DASHBOARD_PASSWORD: string;
  DEFAULT_WORKER_CONCURRENCY: number;
  JOB_RETENTION_COMPLETED_COUNT: number;
  JOB_RETENTION_FAILED_COUNT: number;
  PROM_TICKETS_URL: string;
  WA_API_URL: string;
  WA_API_TOKEN: string;
  WA_FBSTAR_TARGET_NUMBER: string;
  NIS_IFORTE_TICKETS_URL: string;
  NIS_TOKEN: string;
  WA_IFORTE_TARGET_NUMBER: string;
  NIS_EMPLOYEE_SUMMARY_URL: string;
  WA_TICKET_SUMMARY_TARGET_NUMBER: string;
  DEFAULT_DEPARTMENT_ID: number;
  DEFAULT_EXCLUDED_EMPLOYEE_IDS: string;
  IFORTE_ZABBIX_URL: string;
  IFORTE_ZABBIX_USERNAME: string;
  IFORTE_ZABBIX_PASSWORD: string;
  IFORTE_ZABBIX_GRAPH_NAME_FILTER: string;
  IFORTE_GRAPH_ID_PREFIX: string;
  NIS_GRAPH_SYNC_URL: string;
  SILENCE_ALERT_API_URL: string;
  NUSAWORK_TOKEN_API_URL: string;
  NUSAWORK_CLIENT_ID: string;
  NUSAWORK_CLIENT_SECRET: string;
  NUSAWORK_EMPLOYEE_API_URL: string;
  BIRTHDAY_PIC_PHONES: string;
  BIRTHDAY_GIFT_VOUCHER_TEMPLATE_PATH: string;
  BIRTHDAY_GIFT_VOUCHER_PERIOD_DAYS: number;
  BIRTHDAY_WISHES: string;
  NIS_CALLER_ID_URL: string;
  NUSACONTACT_SYNC_URL: string;
  NUSACONTACT_API_KEY: string;
  ISX_BASE_URL: string;
  ZABBIX_URL: string;
  ZABBIX_USERNAME: string;
  ZABBIX_PASSWORD: string;
  NIS_IP_SEARCH_URL: string;
  MIKROTIK_ROUTERS_CONFIG_PATH: string;
  MIKROTIK_GRAPH_ID_PREFIX: string;
  MIKROTIK_SYNC_UPDATED_BY: string;
}

function parseNumber(value: string | undefined, defaultValue: number): number {
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }
  const parsed = Number(value);
  return Number.isNaN(parsed) ? defaultValue : parsed;
}

export function loadEnv(source: Record<string, string | undefined> = process.env): EnvConfig {
  const config: EnvConfig = {
    NODE_ENV: source.NODE_ENV || "development",
    PORT: parseNumber(source.PORT, 3000),
    REDIS_HOST: source.REDIS_HOST || "127.0.0.1",
    REDIS_PORT: parseNumber(source.REDIS_PORT, 6379),
    REDIS_PASSWORD: source.REDIS_PASSWORD ?? "",
    REDIS_DB: parseNumber(source.REDIS_DB, 0),
    API_KEY: source.API_KEY || DEFAULT_API_KEY,
    DASHBOARD_USERNAME: source.DASHBOARD_USERNAME || DEFAULT_DASHBOARD_USERNAME,
    DASHBOARD_PASSWORD: source.DASHBOARD_PASSWORD || DEFAULT_DASHBOARD_PASSWORD,
    DEFAULT_WORKER_CONCURRENCY: parseNumber(source.DEFAULT_WORKER_CONCURRENCY, 5),
    JOB_RETENTION_COMPLETED_COUNT: parseNumber(source.JOB_RETENTION_COMPLETED_COUNT, 1000),
    JOB_RETENTION_FAILED_COUNT: parseNumber(source.JOB_RETENTION_FAILED_COUNT, 5000),
    PROM_TICKETS_URL: source.PROM_TICKETS_URL || "https://metrics.example.com/operator-tickets",
    WA_API_URL: source.WA_API_URL || "https://api.whatsapp.example.com/v2/messages",
    WA_API_TOKEN: source.WA_API_TOKEN || "",
    WA_FBSTAR_TARGET_NUMBER: source.WA_FBSTAR_TARGET_NUMBER || "",
    NIS_IFORTE_TICKETS_URL: source.NIS_IFORTE_TICKETS_URL || "https://api.example.com/tickets/iforte",
    NIS_TOKEN: source.NIS_TOKEN || "",
    WA_IFORTE_TARGET_NUMBER: source.WA_IFORTE_TARGET_NUMBER || "",
    NIS_EMPLOYEE_SUMMARY_URL:
      source.NIS_EMPLOYEE_SUMMARY_URL ||
      "https://api.example.com/tickets/employee-summary",
    WA_TICKET_SUMMARY_TARGET_NUMBER: source.WA_TICKET_SUMMARY_TARGET_NUMBER || "",
    DEFAULT_DEPARTMENT_ID: parseNumber(source.DEFAULT_DEPARTMENT_ID, 34),
    DEFAULT_EXCLUDED_EMPLOYEE_IDS: source.DEFAULT_EXCLUDED_EMPLOYEE_IDS || "",
    IFORTE_ZABBIX_URL:
      source.IFORTE_ZABBIX_URL || "https://zabbix.example.com/api_jsonrpc.php",
    IFORTE_ZABBIX_USERNAME: source.IFORTE_ZABBIX_USERNAME || "",
    IFORTE_ZABBIX_PASSWORD: source.IFORTE_ZABBIX_PASSWORD || "",
    IFORTE_ZABBIX_GRAPH_NAME_FILTER:
      source.IFORTE_ZABBIX_GRAPH_NAME_FILTER || "NUSANET-",
    IFORTE_GRAPH_ID_PREFIX: source.IFORTE_GRAPH_ID_PREFIX || "iforte-",
    NIS_GRAPH_SYNC_URL:
      source.NIS_GRAPH_SYNC_URL || "https://api.example.com/v1/sync/graphs",
    SILENCE_ALERT_API_URL:
      source.SILENCE_ALERT_API_URL ||
      "https://alertmanager.example.com/api/v2/silences",
    NUSAWORK_TOKEN_API_URL:
      source.NUSAWORK_TOKEN_API_URL ||
      "https://nusawork.example.com/auth/api/oauth/token",
    NUSAWORK_CLIENT_ID: source.NUSAWORK_CLIENT_ID || "",
    NUSAWORK_CLIENT_SECRET: source.NUSAWORK_CLIENT_SECRET || "",
    NUSAWORK_EMPLOYEE_API_URL:
      source.NUSAWORK_EMPLOYEE_API_URL ||
      "https://nusawork.example.com/api/v4.1/employee/filter",
    BIRTHDAY_PIC_PHONES: source.BIRTHDAY_PIC_PHONES || "[]",
    BIRTHDAY_GIFT_VOUCHER_TEMPLATE_PATH:
      source.BIRTHDAY_GIFT_VOUCHER_TEMPLATE_PATH ||
      "./assets/birthday-voucher-template.png",
    BIRTHDAY_GIFT_VOUCHER_PERIOD_DAYS: parseNumber(
      source.BIRTHDAY_GIFT_VOUCHER_PERIOD_DAYS,
      30
    ),
    BIRTHDAY_WISHES: source.BIRTHDAY_WISHES || "Happy birthday",
    NIS_CALLER_ID_URL:
      source.NIS_CALLER_ID_URL ||
      "https://api.example.com/nis-gateway/customer/caller-id",
    NUSACONTACT_SYNC_URL:
      source.NUSACONTACT_SYNC_URL || "https://nusacontact.example.com/api/contacts",
    NUSACONTACT_API_KEY: source.NUSACONTACT_API_KEY || "",
    ISX_BASE_URL: source.ISX_BASE_URL || "https://isx.example.com",
    ZABBIX_URL: source.ZABBIX_URL || "https://zabbix.example.com/api_jsonrpc.php",
    ZABBIX_USERNAME: source.ZABBIX_USERNAME || "",
    ZABBIX_PASSWORD: source.ZABBIX_PASSWORD || "",
    NIS_IP_SEARCH_URL:
      source.NIS_IP_SEARCH_URL ||
      "https://api.example.com/nis-gateway/subscriber/ip-search",
    MIKROTIK_ROUTERS_CONFIG_PATH:
      source.MIKROTIK_ROUTERS_CONFIG_PATH || "./routers.json",
    MIKROTIK_GRAPH_ID_PREFIX: source.MIKROTIK_GRAPH_ID_PREFIX || "m",
    MIKROTIK_SYNC_UPDATED_BY: source.MIKROTIK_SYNC_UPDATED_BY || "",
  };

  if (config.NODE_ENV === "production") {
    const invalidCredentials: string[] = [];
    if (!source.API_KEY?.trim() || config.API_KEY === DEFAULT_API_KEY) {
      invalidCredentials.push("API_KEY");
    }
    if (!source.DASHBOARD_USERNAME?.trim() || config.DASHBOARD_USERNAME === DEFAULT_DASHBOARD_USERNAME) {
      invalidCredentials.push("DASHBOARD_USERNAME");
    }
    if (!source.DASHBOARD_PASSWORD?.trim() || config.DASHBOARD_PASSWORD === DEFAULT_DASHBOARD_PASSWORD) {
      invalidCredentials.push("DASHBOARD_PASSWORD");
    }
    if (invalidCredentials.length > 0) {
      throw new Error(
        `[Security] Konfigurasi produksi tidak valid: ${invalidCredentials.join(", ")} wajib diisi dan tidak boleh menggunakan nilai default.`
      );
    }
  }

  return config;
}

export const env = loadEnv();
