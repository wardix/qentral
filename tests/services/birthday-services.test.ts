import { describe, it, expect } from "bun:test";
import { getNusaworkToken, fetchNusaworkEmployees } from "../../src/services/nusawork.service";
import { renderBirthdayVoucher } from "../../src/services/voucher.service";

describe("Modular Birthday Services", () => {
  it("should export Nusawork service functions from src/services/nusawork.service.ts", () => {
    expect(typeof getNusaworkToken).toBe("function");
    expect(typeof fetchNusaworkEmployees).toBe("function");
  });

  it("should export voucher generator from src/services/voucher.service.ts", () => {
    expect(typeof renderBirthdayVoucher).toBe("function");
  });
});
