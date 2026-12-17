import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (name) => name === 'ProbeMatch' || name === 'Profiles',
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Node = any;

/** The SOAP body of a reply, or an empty object for anything that is not one. */
export function soapBody(xml: string): Node {
  try {
    return parser.parse(xml)?.Envelope?.Body ?? {};
  } catch {
    return {};
  }
}

/** Text of an element, whether or not it carries attributes. */
export const text = (node: Node): string | null => {
  const value = typeof node === 'object' && node !== null ? node['#text'] : node;
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : null;
};
