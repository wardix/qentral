import { env } from "../config/env";
import { fetchWithTimeout } from "../shared/http";
import { formatDateInWIB } from "../shared/date";

export interface NusaworkEmployee {
  employee_id: string;
  full_name: string;
  date_of_birth: string;
  mobile_phone?: string;
  whatsapp?: string;
  status_join?: string;
  job_position?: string;
  organization_name?: string;
  [key: string]: any;
}

export async function getNusaworkToken(): Promise<string> {
  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: env.NUSAWORK_CLIENT_ID,
    client_secret: env.NUSAWORK_CLIENT_SECRET,
  });

  const res = await fetchWithTimeout(env.NUSAWORK_TOKEN_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!res.ok) {
    throw new Error(`Gagal mendapatkan token Nusawork: ${res.statusText}`);
  }

  const data = (await res.json()) as { access_token?: string; token?: string };
  const token = data.access_token || data.token;
  if (!token) {
    throw new Error("Token Nusawork tidak ditemukan dalam response");
  }
  return token;
}

export async function fetchNusaworkEmployees(token: string): Promise<NusaworkEmployee[]> {
  const formattedToday = formatDateInWIB();

  const payload = {
    fields: {
      active_status: ["active"],
    },
    page_count: 10000,
    currentPage: 1,
    periods: [formattedToday, formattedToday],
  };

  const res = await fetchWithTimeout(env.NUSAWORK_EMPLOYEE_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Gagal mengambil data karyawan Nusawork: ${res.statusText}`);
  }

  const data = (await res.json()) as any;
  return data?.data?.list || [];
}
