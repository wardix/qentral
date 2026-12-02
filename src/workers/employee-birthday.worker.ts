import { Worker, type WorkerOptions, type Job } from "bullmq";
import { getRedisConnection } from "../config/redis";
import { env } from "../config/env";
import { EMPLOYEE_BIRTHDAY_QUEUE_NAME } from "../queues/employee-birthday.queue";
import { parseDateInWIB, WIB_TIMEZONE } from "../shared/date";
import { sendWhatsAppImage, sendWhatsAppText } from "../shared/whatsapp";
import {
  getNusaworkToken,
  fetchNusaworkEmployees,
  type NusaworkEmployee,
} from "../services/nusawork.service";
import {
  renderBirthdayVoucher,
  type RenderVoucherOptions,
} from "../services/voucher.service";

export {
  EMPLOYEE_BIRTHDAY_QUEUE_NAME,
  getNusaworkToken,
  fetchNusaworkEmployees,
  renderBirthdayVoucher,
};
export type { NusaworkEmployee, RenderVoucherOptions };

export interface EmployeeBirthdayJobData {
  referenceDate?: string;
  targetDate?: string; // "YYYY-MM-DD" or "MM-DD"
  recipients?: string[];
  notify?: string | string[];
  to?: string;
  ccPhones?: string[];
  sendToEmployee?: boolean;
}

export interface EmployeeBirthdayJobResult {
  sent: boolean;
  totalEmployees: number;
  recipients?: string[];
  message?: string;
  sentAt?: string;
}

export function formatPhoneNumber(phoneNumber?: string): string {
  if (!phoneNumber) return "";
  const cleaned = phoneNumber.replace(/@c\.us$/, "").replace(/@s\.whatsapp\.net$/, "");
  if (cleaned.includes("@g.us") || cleaned.includes("@lid")) return cleaned;
  const digitsOnly = cleaned.replace(/[^0-9]/g, "");
  return digitsOnly.startsWith("0") ? "62" + digitsOnly.substring(1) : digitsOnly;
}

export function getUpcomingDateRange(referenceDate?: Date): string[] {
  const dayMap: Record<string, number> = {
    Minggu: 0,
    Senin: 1,
    Selasa: 2,
    Rabu: 3,
    Kamis: 4,
    Jumat: 5,
    Sabtu: 6,
  };
  const longDayFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    weekday: "long",
  });
  const ddmmFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });

  const today = referenceDate ? new Date(referenceDate) : new Date();
  const dayName = longDayFormatter.format(today);
  const currentDayIdx = dayMap[dayName] ?? today.getDay();
  const nextWeekDiffDays = 7 - currentDayIdx;

  const upcomingDates: string[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(today.getTime() + (nextWeekDiffDays + i) * 86400000);
    upcomingDates.push(ddmmFormatter.format(date));
  }
  return upcomingDates;
}

export function filterUpcomingBirthdays(
  employees: NusaworkEmployee[],
  referenceDate?: Date
): NusaworkEmployee[] {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });
  const upcomingDates = getUpcomingDateRange(referenceDate);

  return employees
    .filter((employee) => employee.status_join !== "Internship")
    .filter((employee) => {
      if (!employee.date_of_birth) return false;
      const birthDate = parseDateInWIB(employee.date_of_birth);
      return upcomingDates.some((date) => date === formatter.format(birthDate));
    });
}

export function filterTodayBirthdays(
  employees: NusaworkEmployee[],
  targetDateOrRef?: string | Date
): NusaworkEmployee[] {
  let targetMMDD: string | undefined;

  if (typeof targetDateOrRef === "string") {
    const trimmed = targetDateOrRef.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      targetMMDD = trimmed.substring(5); // "MM-DD"
    } else if (/^\d{2}-\d{2}$/.test(trimmed)) {
      targetMMDD = trimmed; // "MM-DD"
    } else if (/^\d{1,2}-\d{1,2}$/.test(trimmed)) {
      const parts = trimmed.split("-");
      targetMMDD = `${parts[0]!.padStart(2, "0")}-${parts[1]!.padStart(2, "0")}`;
    }
  }

  if (targetMMDD) {
    return employees
      .filter((employee) => employee.status_join !== "Internship")
      .filter((employee) => {
        if (!employee.date_of_birth) return false;
        return employee.date_of_birth.substring(5) === targetMMDD;
      });
  }

  const today = targetDateOrRef ? new Date(targetDateOrRef) : new Date();
  const formatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "2-digit",
  });
  const ddmmToday = formatter.format(today);

  return employees
    .filter((employee) => employee.status_join !== "Internship")
    .filter((employee) => {
      if (!employee.date_of_birth) return false;
      const birthDate = parseDateInWIB(employee.date_of_birth);
      return ddmmToday === formatter.format(birthDate);
    });
}

export function formatUpcomingBirthdayMessage(employees: NusaworkEmployee[]): string {
  const notifLines = employees.map(
    (e) => `${e.date_of_birth.substring(5)} ${e.full_name}`
  );
  return `Upcoming birthday:\n${notifLines.join("\n")}`;
}

export function resolveRecipientPhones(jobData?: EmployeeBirthdayJobData): string[] {
  if (Array.isArray(jobData?.recipients) && jobData.recipients.length > 0) {
    return jobData.recipients;
  }
  if (jobData?.notify) {
    return Array.isArray(jobData.notify) ? jobData.notify : [jobData.notify];
  }

  const rawPhones = env.BIRTHDAY_PIC_PHONES;
  if (!rawPhones || rawPhones.trim() === "") return [];

  try {
    const parsed = JSON.parse(rawPhones);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    return rawPhones.split(",").map((s) => s.trim()).filter(Boolean);
  }

  return [];
}

export async function sendWaImage(
  to: string,
  imageBase64: string,
  caption: string
): Promise<void> {
  await sendWhatsAppImage(to, imageBase64, caption);
}

export async function employeeBirthdayProcessor(
  job: Job<EmployeeBirthdayJobData, EmployeeBirthdayJobResult>
): Promise<EmployeeBirthdayJobResult> {
  await job.updateProgress(10);
  await job.log(`[Birthday] Memproses reminder ulang tahun, Job ID: ${job.id}`);

  const refDate = job.data?.referenceDate ? new Date(job.data.referenceDate) : new Date();

  const token = await getNusaworkToken();
  await job.updateProgress(30);

  const employees = await fetchNusaworkEmployees(token);
  await job.updateProgress(50);

  // Handle daily-voucher (kirim voucher gambar ulang tahun ke karyawan & CC PIC / requester)
  if (job.name === "daily-voucher") {
    const targetDate = job.data?.targetDate;
    const todayEmployees = filterTodayBirthdays(employees, targetDate || refDate);

    // Resolve requester/notify recipients if specified
    const requesterRecipients: string[] = [];
    if (job.data?.notify) {
      const notifies = Array.isArray(job.data.notify) ? job.data.notify : [job.data.notify];
      requesterRecipients.push(...notifies.map(formatPhoneNumber).filter(Boolean));
    }
    if (job.data?.to) {
      const formattedTo = formatPhoneNumber(job.data.to);
      if (formattedTo && !requesterRecipients.includes(formattedTo)) {
        requesterRecipients.push(formattedTo);
      }
    }
    if (Array.isArray(job.data?.recipients)) {
      for (const r of job.data.recipients) {
        const formattedR = formatPhoneNumber(r);
        if (formattedR && !requesterRecipients.includes(formattedR)) {
          requesterRecipients.push(formattedR);
        }
      }
    }

    const sendToEmployee = job.data?.sendToEmployee ?? true;

    if (todayEmployees.length === 0) {
      await job.updateProgress(100);
      const msg = targetDate
        ? `Tidak ada karyawan yang berulang tahun pada tanggal ${targetDate}`
        : "Tidak ada karyawan yang berulang tahun hari ini";
      await job.log(`[Birthday] ${msg}.`);

      if (requesterRecipients.length > 0) {
        for (const reqPhone of requesterRecipients) {
          await sendWhatsAppText(reqPhone, `ℹ️ ${msg}.`, { throwOnError: false });
        }
      }

      return {
        sent: false,
        totalEmployees: 0,
        message: msg,
      };
    }

    let ccPhones: string[] = [];
    if (job.data?.ccPhones) {
      ccPhones = job.data.ccPhones.map(formatPhoneNumber).filter(Boolean);
    } else if (sendToEmployee && requesterRecipients.length === 0) {
      ccPhones = resolveRecipientPhones().map(formatPhoneNumber).filter(Boolean);
    }

    const voucherPeriodDays = env.BIRTHDAY_GIFT_VOUCHER_PERIOD_DAYS || 30;
    let baseDate = refDate;
    if (targetDate) {
      const trimmed = targetDate.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        baseDate = parseDateInWIB(trimmed);
      } else if (/^\d{1,2}-\d{1,2}$/.test(trimmed)) {
        const currentYear = refDate.getFullYear();
        const [mm, dd] = trimmed.split("-");
        baseDate = parseDateInWIB(`${currentYear}-${mm!.padStart(2, "0")}-${dd!.padStart(2, "0")}`);
      }
    }

    const endPeriodDate = new Date(baseDate.getTime() + 86400000 * voucherPeriodDays);
    const sentRecipients: string[] = [];

    await job.updateProgress(70);
    await job.log(`[Birthday] Merender voucher ulang tahun untuk ${todayEmployees.length} karyawan...`);

    for (const employee of todayEmployees) {
      const voucherBuffer = await renderBirthdayVoucher({
        name: employee.full_name,
        endPeriodDate,
      });
      const imageBase64 = voucherBuffer.toString("base64");

      if (sendToEmployee) {
        const empPhone = formatPhoneNumber(employee.whatsapp || employee.mobile_phone);
        if (empPhone) {
          await sendWaImage(empPhone, imageBase64, env.BIRTHDAY_WISHES);
          sentRecipients.push(empPhone);
        }
      }

      for (const reqPhone of requesterRecipients) {
        await sendWaImage(reqPhone, imageBase64, env.BIRTHDAY_WISHES);
        sentRecipients.push(reqPhone);
      }

      for (const ccPhone of ccPhones) {
        await sendWaImage(ccPhone, imageBase64, env.BIRTHDAY_WISHES);
        sentRecipients.push(ccPhone);
      }
    }

    await job.updateProgress(100);
    await job.log("[Birthday] Berhasil mengirimkan voucher ulang tahun.");

    return {
      sent: true,
      totalEmployees: todayEmployees.length,
      recipients: sentRecipients,
      sentAt: new Date().toISOString(),
    };
  }

  // Handle upcoming-reminder
  const matched = filterUpcomingBirthdays(employees, refDate);

  if (matched.length === 0) {
    await job.updateProgress(100);
    await job.log("[Birthday] Tidak ada karyawan yang berulang tahun di minggu depan.");
    return {
      sent: false,
      totalEmployees: 0,
      message: "Tidak ada karyawan yang berulang tahun minggu depan",
    };
  }

  // Urutkan karyawan secara kronologis dengan parsing tanggal WIB yang konsisten
  const currentYear = refDate.getFullYear();
  matched.sort((a, b) => {
    const aBirthday = parseDateInWIB(a.date_of_birth);
    const bBirthday = parseDateInWIB(b.date_of_birth);

    aBirthday.setFullYear(currentYear);
    bBirthday.setFullYear(currentYear);

    if (aBirthday < refDate) {
      aBirthday.setFullYear(currentYear + 1);
    }
    if (bBirthday < refDate) {
      bBirthday.setFullYear(currentYear + 1);
    }

    return aBirthday.getTime() - bBirthday.getTime();
  });

  const fullMessage = formatUpcomingBirthdayMessage(matched);
  const targetRecipients = resolveRecipientPhones(job.data);

  await job.updateProgress(70);
  await job.log(`[Birthday] Mengirim notifikasi untuk ${matched.length} karyawan ke ${targetRecipients.length} penerima`);

  for (const recipient of targetRecipients) {
    await sendWhatsAppText(recipient, fullMessage);
  }

  await job.updateProgress(100);
  await job.log("[Birthday] Pengiriman pengingat ulang tahun minggu depan berhasil diselesaikan.");

  return {
    sent: true,
    totalEmployees: matched.length,
    recipients: targetRecipients,
    sentAt: new Date().toISOString(),
  };
}

export function createEmployeeBirthdayWorker(
  options?: Partial<WorkerOptions>
): Worker<EmployeeBirthdayJobData, EmployeeBirthdayJobResult> {
  const isTest = process.env.NODE_ENV === "test";
  return new Worker<EmployeeBirthdayJobData, EmployeeBirthdayJobResult>(
    EMPLOYEE_BIRTHDAY_QUEUE_NAME,
    employeeBirthdayProcessor,
    {
      connection: getRedisConnection() as any,
      concurrency: env.DEFAULT_WORKER_CONCURRENCY,
      autorun: !isTest,
      ...options,
    }
  );
}
