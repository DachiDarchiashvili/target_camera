// Written from the ONVIF specification, not captured from a Tenda IT7-PCS.
// A real camera may differ in prefixes and ordering; the parsers ignore both.

export const probeMatches = (xaddrs: string, scopes: string) => `<?xml version="1.0" encoding="UTF-8"?>
<SOAP-ENV:Envelope xmlns:SOAP-ENV="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<SOAP-ENV:Header><wsa:MessageID>uuid:1b2c</wsa:MessageID><wsa:RelatesTo>uuid:probe-1</wsa:RelatesTo></SOAP-ENV:Header>
<SOAP-ENV:Body><d:ProbeMatches><d:ProbeMatch>
<wsa:EndpointReference><wsa:Address>urn:uuid:8f1c-0001</wsa:Address></wsa:EndpointReference>
<d:Types>dn:NetworkVideoTransmitter tds:Device</d:Types>
<d:Scopes>${scopes}</d:Scopes>
<d:XAddrs>${xaddrs}</d:XAddrs>
<d:MetadataVersion>1</d:MetadataVersion>
</d:ProbeMatch></d:ProbeMatches></SOAP-ENV:Body></SOAP-ENV:Envelope>`;

export const defaultProbeMatches = probeMatches(
  'http://[fe80::1234]/onvif/device_service http://192.168.1.64:80/onvif/device_service',
  'onvif://www.onvif.org/type/video_encoder onvif://www.onvif.org/name/IT7%2DPCS onvif://www.onvif.org/hardware/IT7-PCS onvif://www.onvif.org/Profile/S',
);

const envelope = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope" xmlns:tds="http://www.onvif.org/ver10/device/wsdl" xmlns:trt="http://www.onvif.org/ver10/media/wsdl" xmlns:tt="http://www.onvif.org/ver10/schema">
<env:Body>${body}</env:Body></env:Envelope>`;

export const dateTime = envelope(`<tds:GetSystemDateAndTimeResponse><tds:SystemDateAndTime>
<tt:DateTimeType>NTP</tt:DateTimeType><tt:UTCDateTime>
<tt:Time><tt:Hour>10</tt:Hour><tt:Minute>5</tt:Minute><tt:Second>30</tt:Second></tt:Time>
<tt:Date><tt:Year>2026</tt:Year><tt:Month>12</tt:Month><tt:Day>17</tt:Day></tt:Date>
</tt:UTCDateTime></tds:SystemDateAndTime></tds:GetSystemDateAndTimeResponse>`);

export const capabilities = (mediaUrl: string) =>
  envelope(`<tds:GetCapabilitiesResponse><tds:Capabilities>
<tt:Device><tt:XAddr>http://192.168.1.64/onvif/device_service</tt:XAddr></tt:Device>
<tt:Media><tt:XAddr>${mediaUrl}</tt:XAddr></tt:Media>
</tds:Capabilities></tds:GetCapabilitiesResponse>`);

const profile = (token: string, name: string, encoding: string, width: number, height: number) =>
  `<trt:Profiles token="${token}" fixed="true"><tt:Name>${name}</tt:Name>
<tt:VideoEncoderConfiguration token="enc_${token}"><tt:Name>${name}</tt:Name><tt:Encoding>${encoding}</tt:Encoding>
<tt:Resolution><tt:Width>${width}</tt:Width><tt:Height>${height}</tt:Height></tt:Resolution></tt:VideoEncoderConfiguration></trt:Profiles>`;

export const profiles = envelope(`<trt:GetProfilesResponse>
${profile('sub', 'SubStream', 'H264', 640, 360)}
${profile('main', 'MainStream', 'H265', 2560, 1440)}
</trt:GetProfilesResponse>`);

export const streamUri = (uri: string) =>
  envelope(`<trt:GetStreamUriResponse><trt:MediaUri><tt:Uri>${uri}</tt:Uri>
<tt:InvalidAfterConnect>false</tt:InvalidAfterConnect></trt:MediaUri></trt:GetStreamUriResponse>`);

export const fault = (subcode: string, reason: string) => `<?xml version="1.0" encoding="UTF-8"?>
<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope" xmlns:ter="http://www.onvif.org/ver10/error"><env:Body><env:Fault>
<env:Code><env:Value>env:Sender</env:Value><env:Subcode><env:Value>${subcode}</env:Value></env:Subcode></env:Code>
<env:Reason><env:Text xml:lang="en">${reason}</env:Text></env:Reason>
</env:Fault></env:Body></env:Envelope>`;
