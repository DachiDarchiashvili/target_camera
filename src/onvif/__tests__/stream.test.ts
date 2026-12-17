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

  it.each(['rtsp://h?a@evil/x', 'rtsp://h#a@evil/x'])(
    'does not mistake the rest of the address for a login: %s',
    (uri) => {
      const out = withCredentials(uri, { username: 'a', password: 'b' });
      expect(out.startsWith('rtsp://a:b@h')).toBe(true);
    },
  );

  it.each(['rtsp://h\\a@evil/x', 'rtsp://h a@evil/x', 'rtsp://a@b@evil/x'])('refuses an address whose host is unclear: %s', (uri) => {
    expect(() => withCredentials(uri, { username: 'a', password: 'b' })).toThrow();
  });
});
