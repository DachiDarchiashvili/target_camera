import { describe, expect, it } from 'vitest';

import { buildProbe, parseProbeMatches } from '@/onvif/discovery';
import {
  getStreamUri,
  parseCameraTime,
  parseFault,
  parseMediaUrl,
  parseProfiles,
  parseStreamUri,
  request,
} from '@/onvif/messages';
import * as fx from './fixtures';

describe('discovery', () => {
  it('builds a probe for ONVIF video transmitters with the given message id', () => {
    const xml = buildProbe('uuid:probe-1');
    expect(xml).toContain('<wsa:MessageID>uuid:probe-1</wsa:MessageID>');
    expect(xml).toContain('NetworkVideoTransmitter');
    expect(xml).toContain('http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe');
  });

  it('reads a camera from a probe reply', () => {
    expect(parseProbeMatches(fx.defaultProbeMatches)).toEqual([
      {
        id: 'urn:uuid:8f1c-0001',
        name: 'IT7-PCS',
        serviceUrl: 'http://192.168.1.64:80/onvif/device_service',
      },
    ]);
  });

  it('skips addresses that are not plain IPv4 http', () => {
    const xml = fx.probeMatches('http://[fe80::1]/onvif/device_service https://cam.local/x', '');
    expect(parseProbeMatches(xml)).toEqual([]);
  });

  it.each(['', 'not xml at all', '<a><b/></a>'])('ignores a reply that is %j', (text) => {
    expect(parseProbeMatches(text)).toEqual([]);
  });
});

describe('requests', () => {
  it('wraps a call in a SOAP envelope, with the login header when given', () => {
    const plain = request('<tds:GetCapabilities/>');
    expect(plain).toContain('<s:Body><tds:GetCapabilities/></s:Body>');
    expect(plain).not.toContain('<s:Header>');
    expect(request('<x/>', '<h/>')).toContain('<s:Header><h/></s:Header>');
  });
});

describe('stream request', () => {
  it('escapes the profile token it was given by the camera', () => {
    const xml = getStreamUri('a</trt:ProfileToken><x>"&');
    expect(xml).toContain('<trt:ProfileToken>a&lt;/trt:ProfileToken&gt;&lt;x&gt;&quot;&amp;</trt:ProfileToken>');
  });
});

describe('replies', () => {
  it('reads the camera clock as UTC milliseconds', () => {
    expect(parseCameraTime(fx.dateTime)).toBe(Date.UTC(2026, 11, 17, 10, 5, 30));
    expect(parseCameraTime('<x/>')).toBeNull();
  });

  it('reads the media service address', () => {
    expect(parseMediaUrl(fx.capabilities('http://192.168.1.64/onvif/media_service'))).toBe(
      'http://192.168.1.64/onvif/media_service',
    );
    expect(parseMediaUrl('<x/>')).toBeNull();
  });

  it('reads profiles with encoding and size', () => {
    expect(parseProfiles(fx.profiles)).toEqual([
      { token: 'sub', name: 'SubStream', encoding: 'H264', width: 640, height: 360 },
      { token: 'main', name: 'MainStream', encoding: 'H265', width: 2560, height: 1440 },
    ]);
  });

  it('reads the stream address', () => {
    expect(parseStreamUri(fx.streamUri('rtsp://192.168.1.64:554/live/main'))).toBe(
      'rtsp://192.168.1.64:554/live/main',
    );
    expect(parseStreamUri('<x/>')).toBeNull();
  });

  it('recognises a login fault and any other fault', () => {
    expect(parseFault(fx.fault('ter:NotAuthorized', 'Sender not authorized'))).toEqual({
      notAuthorized: true,
      reason: 'Sender not authorized',
    });
    expect(parseFault(fx.fault('ter:InvalidArgVal', 'Bad token'))).toEqual({
      notAuthorized: false,
      reason: 'Bad token',
    });
    expect(parseFault(fx.dateTime)).toBeNull();
  });
});
