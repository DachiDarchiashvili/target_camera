import { t } from '@/i18n';

import { escapeXml } from './security';
import { soapBody, text, type Node } from './xml';

/** A complete SOAP request. `header` is the login block, if any. */
export function request(body: string, header?: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"' +
    ' xmlns:tds="http://www.onvif.org/ver10/device/wsdl"' +
    ' xmlns:trt="http://www.onvif.org/ver10/media/wsdl"' +
    ' xmlns:tt="http://www.onvif.org/ver10/schema">' +
    (header ? `<s:Header>${header}</s:Header>` : '') +
    `<s:Body>${body}</s:Body></s:Envelope>`
  );
}

export const getSystemDateAndTime = '<tds:GetSystemDateAndTime/>';
export const getCapabilities = '<tds:GetCapabilities><tds:Category>Media</tds:Category></tds:GetCapabilities>';
export const getProfiles = '<trt:GetProfiles/>';
export const getStreamUri = (profileToken: string) =>
  '<trt:GetStreamUri><trt:StreamSetup><tt:Stream>RTP-Unicast</tt:Stream>' +
  '<tt:Transport><tt:Protocol>RTSP</tt:Protocol></tt:Transport></trt:StreamSetup>' +
  `<trt:ProfileToken>${escapeXml(profileToken)}</trt:ProfileToken></trt:GetStreamUri>`;

export type Profile = { token: string; name: string; encoding: string; width: number; height: number };

/** Camera clock in UTC milliseconds. */
export function parseCameraTime(xml: string): number | null {
  const utc = soapBody(xml).GetSystemDateAndTimeResponse?.SystemDateAndTime?.UTCDateTime;
  if (!utc) return null;
  const n = (v: Node) => Number(text(v));
  const parts = [utc.Date?.Year, utc.Date?.Month, utc.Date?.Day, utc.Time?.Hour, utc.Time?.Minute, utc.Time?.Second].map(n);
  if (parts.some((p) => !Number.isFinite(p))) return null;
  const [year, month, day, hour, minute, second] = parts;
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

export const parseMediaUrl = (xml: string): string | null =>
  text(soapBody(xml).GetCapabilitiesResponse?.Capabilities?.Media?.XAddr);

export function parseProfiles(xml: string): Profile[] {
  const profiles: Node[] = soapBody(xml).GetProfilesResponse?.Profiles ?? [];
  return profiles.flatMap((p) => {
    const encoder = p.VideoEncoderConfiguration;
    const width = Number(text(encoder?.Resolution?.Width));
    const height = Number(text(encoder?.Resolution?.Height));
    const token = p['@_token'];
    if (!token || !width || !height) return [];
    return [{ token, name: text(p.Name) ?? token, encoding: text(encoder.Encoding) ?? 'unknown', width, height }];
  });
}

export const parseStreamUri = (xml: string): string | null =>
  text(soapBody(xml).GetStreamUriResponse?.MediaUri?.Uri);

export type Fault = { notAuthorized: boolean; reason: string };

export function parseFault(xml: string): Fault | null {
  const fault = soapBody(xml).Fault;
  if (!fault) return null;
  return {
    notAuthorized: /not ?authori[sz]ed/i.test(JSON.stringify(fault)),
    reason: text(fault.Reason?.Text) ?? text(fault.faultstring) ?? t('camera.refused'),
  };
}
