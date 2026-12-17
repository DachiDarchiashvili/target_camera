import { afterEach, describe, expect, it, vi } from 'vitest';

import { httpTransport } from '@/camera/httpTransport';

const reply = (url: string) => ({ url, status: 200, text: async () => '<ok/>' });

afterEach(() => vi.unstubAllGlobals());

describe('httpTransport', () => {
  it('returns what the camera said', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => reply(url)));
    await expect(httpTransport('http://192.168.1.64/x', '<a/>')).resolves.toEqual({ status: 200, text: '<ok/>' });
  });

  it('asks fetch not to follow redirects', async () => {
    const fetchStub = vi.fn(async (url: string, _init: RequestInit) => reply(url));
    vi.stubGlobal('fetch', fetchStub);
    await httpTransport('http://192.168.1.64/x', '<a/>');
    expect(fetchStub.mock.calls[0][1].redirect).toBe('error');
  });

  it('refuses an answer that came from another host after a redirect', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply('http://evil.example/x')));
    await expect(httpTransport('http://192.168.1.64/x', '<a/>')).rejects.toThrow(/redirect/i);
  });
});
