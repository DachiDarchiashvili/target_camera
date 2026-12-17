import type { Transport } from '@/onvif/client';

const TIMEOUT_MS = 6000;

const hostOf = (url: string) => /^\w+:\/\/([^/?#]*)/.exec(url)?.[1] ?? '';

/** Posts a SOAP request over the local network. Rejects when the camera cannot be reached. */
export const httpTransport: Transport = async (url, body) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' },
      body,
      redirect: 'error',
      signal: controller.signal,
    });
    // fetch follows redirects, and the login must never go to a host the user did not pick.
    if (response.url && hostOf(response.url) !== hostOf(url)) {
      throw new Error('The camera sent the request to another address (redirect)');
    }
    return { status: response.status, text: await response.text() };
  } finally {
    clearTimeout(timer);
  }
};
