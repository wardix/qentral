import { describe, it, expect, mock, afterEach } from "bun:test";
import {
  normalizeWaRecipient,
  sendWhatsAppText,
  sendWhatsAppImage,
} from "../../src/shared/whatsapp";
import { env } from "../../src/config/env";

describe("Shared WhatsApp Service", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("should strip @c.us suffix while preserving @g.us and @lid", () => {
    expect(normalizeWaRecipient("628123456789@c.us")).toBe("628123456789");
    expect(normalizeWaRecipient("628123456789@g.us")).toBe("628123456789@g.us");
    expect(normalizeWaRecipient("123456789@lid")).toBe("123456789@lid");
  });

  it("should send text message to WA_API_URL with Bearer token", async () => {
    let capturedUrl = "";
    let capturedInit: any = null;

    globalThis.fetch = mock(async (url: any, init?: any) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    await sendWhatsAppText("628123456789@c.us", "Halo Qentral");

    expect(capturedUrl).toBe(env.WA_API_URL);
    expect(capturedInit?.method).toBe("POST");
    expect(capturedInit?.headers?.Authorization).toBe(`Bearer ${env.WA_API_TOKEN}`);
    expect(JSON.parse(capturedInit?.body)).toEqual({
      to: "628123456789",
      body: "text",
      text: "Halo Qentral",
    });
  });

  it("should throw on non-ok response by default, and allow throwOnError: false", async () => {
    globalThis.fetch = mock(async () => {
      return new Response("Bad Gateway", { status: 502, statusText: "Bad Gateway" });
    }) as any;

    await expect(sendWhatsAppText("628123456789", "Fail test")).rejects.toThrow("Gagal mengirim WhatsApp");

    const res = await sendWhatsAppText("628123456789", "No throw", { throwOnError: false });
    expect(res.status).toBe(502);
  });

  it("should send image message with base64 payload and caption", async () => {
    let capturedBody: any = null;

    globalThis.fetch = mock(async (_url: any, init?: any) => {
      capturedBody = JSON.parse(init?.body);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as any;

    await sendWhatsAppImage("628123456789@c.us", "BASE64DATA", "Happy Birthday!");

    expect(capturedBody).toEqual({
      to: "628123456789",
      body: "image",
      image: "BASE64DATA",
      caption: "Happy Birthday!",
    });
  });
});
