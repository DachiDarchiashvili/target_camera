import { describe, expect, it } from 'vitest';

import { withCredentials } from '@/onvif/stream';

describe('withCredentials', () => {
  it('puts an encoded login in front of the host', () => {
    expect(withCredentials('rtsp://192.168.1.64:554/live/main', { username: 'admin', password: 'p@ss:w/rd' })).toBe(
      'rtsp://admin:p%40ss%3Aw%2Frd@192.168.1.64:554/live/main',
    );
  });

  it('leaves the address alone without a login, and replaces any login already there', () => {
    expect(withCredentials('rtsp://h/x', null)).toBe('rtsp://h/x');
    expect(withCredentials('rtsp://old:pw@h/x', { username: 'a', password: 'b' })).toBe('rtsp://a:b@h/x');
  });
});
