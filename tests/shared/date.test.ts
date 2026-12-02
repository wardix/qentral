import { describe, it, expect } from "bun:test";
import { formatDateInWIB, getYesterdayDateWIB, parseDateInWIB } from "../../src/shared/date";

describe("WIB Date & Timezone Helpers", () => {
  it("should format UTC timestamps accurately in WIB (Asia/Jakarta, UTC+7)", () => {
    // 2026-10-25T18:30:00Z == 2026-10-26 01:30 WIB
    const earlyMorningWib = new Date("2026-10-25T18:30:00.000Z");
    expect(formatDateInWIB(earlyMorningWib)).toBe("2026-10-26");
  });

  it("should return yesterday in WIB even when executed between 00:00 and 06:59 WIB", () => {
    // 2026-10-25T18:30:00Z is 2026-10-26 01:30 WIB -> yesterday MUST be 2026-10-25 (not 2026-10-24)
    const earlyMorningWib = new Date("2026-10-25T18:30:00.000Z");
    expect(getYesterdayDateWIB(earlyMorningWib)).toBe("2026-10-25");

    // 2026-10-26T03:00:00Z is 2026-10-26 10:00 WIB -> yesterday is 2026-10-25
    const lateMorningWib = new Date("2026-10-26T03:00:00.000Z");
    expect(getYesterdayDateWIB(lateMorningWib)).toBe("2026-10-25");
  });

  it("should parse YYYY-MM-DD dates consistently as midnight WIB (+07:00)", () => {
    const parsed = parseDateInWIB("1995-08-17");
    expect(parsed.toISOString()).toBe("1995-08-16T17:00:00.000Z");
    expect(formatDateInWIB(parsed)).toBe("1995-08-17");
  });
});
