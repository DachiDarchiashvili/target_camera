import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { sha1, toBase64, utf8 } from '@/onvif/sha1';
import { passwordDigest, securityHeader } from '@/onvif/security';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('sha1', () => {
  it.each(['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'héllo wörld 🎯'.repeat(20)])(
    'matches node for %j',
    (text) => {
      expect(hex(sha1(utf8(text)))).toBe(createHash('sha1').update(text).digest('hex'));
    },
  );
});

describe('login header', () => {
  const nonce = Uint8Array.from({ length: 16 }, (_, i) => i * 7);
  const created = '2026-12-17T10:00:00Z';

  it('signs nonce, time and password the way WS-Security expects', () => {
    const want = createHash('sha1')
      .update(Buffer.concat([Buffer.from(nonce), Buffer.from(created + 'p4ss')]))
      .digest('base64');
    expect(passwordDigest(nonce, created, 'p4ss')).toBe(want);
  });

  it('puts the user, digest, nonce and time in the header, never the password', () => {
    const xml = securityHeader({ username: 'admin', password: 'p4ss' }, nonce, created);
    expect(xml).toContain('<wsse:Username>admin</wsse:Username>');
    expect(xml).toContain(`>${passwordDigest(nonce, created, 'p4ss')}</wsse:Password>`);
    expect(xml).toContain(`>${toBase64(nonce)}</wsse:Nonce>`);
    expect(xml).toContain(`<wsu:Created>${created}</wsu:Created>`);
    expect(xml).not.toContain('p4ss</');
  });

  it('escapes XML in the user name', () => {
    expect(securityHeader({ username: 'a<b&c', password: 'x' }, nonce, created)).toContain('a&lt;b&amp;c');
  });
});
