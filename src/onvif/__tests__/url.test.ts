import { describe, expect, it } from 'vitest';

import { authorityOf, hostOf } from '@/onvif/url';

describe('address parts', () => {
  it.each([
    ['http://192.168.1.64/onvif', '192.168.1.64', '192.168.1.64'],
    ['http://192.168.1.64:8080/onvif', '192.168.1.64', '192.168.1.64:8080'],
    ['rtsp://admin:p%40ss@cam.local:554/live?x=a@b', 'cam.local', 'cam.local:554'],
    ['not an address', '', ''],
  ])('%s', (url, host, authority) => {
    expect(hostOf(url)).toBe(host);
    expect(authorityOf(url)).toBe(authority);
  });
});
