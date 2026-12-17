import { soapBody, text, type Node } from './xml';

export type DiscoveredDevice = { id: string; name: string | null; serviceUrl: string };

export function buildProbe(messageId: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope"' +
    ' xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing"' +
    ' xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"' +
    ' xmlns:dn="http://www.onvif.org/ver10/network/wsdl">' +
    '<e:Header>' +
    `<wsa:MessageID>${messageId}</wsa:MessageID>` +
    '<wsa:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</wsa:To>' +
    '<wsa:Action e:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</wsa:Action>' +
    '</e:Header>' +
    '<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body>' +
    '</e:Envelope>'
  );
}

const PLAIN_IPV4_HTTP = /^http:\/\/\d{1,3}(\.\d{1,3}){3}(:\d+)?\//;

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

function scopeValue(scopes: string[], kind: string): string | null {
  const prefix = `onvif://www.onvif.org/${kind}/`;
  const scope = scopes.find((s) => s.startsWith(prefix));
  return scope ? decode(scope.slice(prefix.length)) : null;
}

/** Cameras in one probe reply. Matches without a plain IPv4 http address are dropped. */
export function parseProbeMatches(xml: string): DiscoveredDevice[] {
  const matches: Node[] = soapBody(xml).ProbeMatches?.ProbeMatch ?? [];
  return matches.flatMap((match) => {
    const serviceUrl = (text(match.XAddrs) ?? '').split(/\s+/).find((u) => PLAIN_IPV4_HTTP.test(u));
    if (!serviceUrl) return [];
    const scopes = (text(match.Scopes) ?? '').split(/\s+/);
    return [
      {
        id: text(match.EndpointReference?.Address) ?? serviceUrl,
        name: scopeValue(scopes, 'name') ?? scopeValue(scopes, 'hardware'),
        serviceUrl,
      },
    ];
  });
}
