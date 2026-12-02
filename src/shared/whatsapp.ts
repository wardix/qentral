import { env } from "../config/env";
import { fetchWithTimeout } from "./http";

export interface SendWhatsAppOptions {
  throwOnError?: boolean;
}

export function normalizeWaRecipient(to: string): string {
  return to.endsWith("@c.us") ? to.replace(/@c\.us$/, "") : to;
}

export async function sendWhatsAppText(
  to: string,
  text: string,
  options: SendWhatsAppOptions = {}
): Promise<Response> {
  const { throwOnError = true } = options;
  const safeTo = normalizeWaRecipient(to);

  const response = await fetchWithTimeout(env.WA_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.WA_API_TOKEN}`,
    },
    body: JSON.stringify({
      to: safeTo,
      body: "text",
      text,
    }),
  });

  if (throwOnError && !response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Gagal mengirim WhatsApp ke ${safeTo}: ${response.statusText}${errorText ? ` - ${errorText}` : ""}`
    );
  }

  return response;
}

export async function sendWhatsAppImage(
  to: string,
  imageBase64: string,
  caption: string,
  options: SendWhatsAppOptions = {}
): Promise<Response> {
  const { throwOnError = true } = options;
  const safeTo = normalizeWaRecipient(to);

  const response = await fetchWithTimeout(env.WA_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.WA_API_TOKEN}`,
    },
    body: JSON.stringify({
      to: safeTo,
      body: "image",
      image: imageBase64,
      caption,
    }),
  });

  if (throwOnError && !response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Gagal mengirim WhatsApp ke ${safeTo}: ${response.statusText}${errorText ? ` - ${errorText}` : ""}`
    );
  }

  return response;
}
