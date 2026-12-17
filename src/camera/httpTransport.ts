import type { Transport } from '@/onvif/client';

const TIMEOUT_MS = 6000;

/** Posts a SOAP request over the local network. Rejects when the camera cannot be reached. */
export const httpTransport: Transport = async (url, body) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' },
      body,
      signal: controller.signal,
    });
    return { status: response.status, text: await response.text() };
  } finally {
    clearTimeout(timer);
  }
};
