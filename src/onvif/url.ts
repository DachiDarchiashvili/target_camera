/** The host and port of an address, without any login; empty when there is none. */
export const authorityOf = (url: string): string => /^\w+:\/\/(?:[^@/?#]*@)?([^/?#]*)/.exec(url)?.[1] ?? '';

/** The host of an address, without login or port; empty when there is none. */
export const hostOf = (url: string): string => authorityOf(url).replace(/:\d*$/, '');
