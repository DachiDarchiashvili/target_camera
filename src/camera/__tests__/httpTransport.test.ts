import { afterEach, describe, expect, it, vi } from 'vitest';

import { httpTransport } from '@/camera/httpTransport';

const reply = (url: string) => ({ url, status: 200, text: async () => '<ok/>' });

afterEach(() => vi.unstubAllGlobals());

describe('httpTransport', () => {
  it('returns what the camera said', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => reply(url)));
    await expect(httpTransport('http://192.168.1.64/x', '<a/>')).resolves.toEqual({ status: 200, text: '<ok/>' });
  });

  it('refuses an answer that came from another host after a redirect', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply('http://evil.example/x')));
    await expect(httpTransport('http://192.168.1.64/x', '<a/>')).rejects.toThrow(/redirect/i);
  });
});
