export const WIB_TIMEZONE = "Asia/Jakarta";

const wibDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: WIB_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatDateInWIB(date: Date = new Date()): string {
  return wibDateFormatter.format(date);
}

export function getYesterdayDateWIB(referenceDate: Date = new Date()): string {
  const yesterday = new Date(referenceDate.getTime() - 86_400_000);
  return formatDateInWIB(yesterday);
}

export function parseDateInWIB(dateStr: string): Date {
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T00:00:00+07:00`);
  }
  return new Date(trimmed);
}
