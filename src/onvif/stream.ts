import type { Credentials } from './security';

/** The stream address with a login in it, which is how the video player signs in. */
export function withCredentials(uri: string, credentials: Credentials | null): string {
  if (!credentials) return uri;
  // A player may read a backslash, a space or a second @ differently, and send the login elsewhere.
  const authority = /^\w+:\/\/([^/?#]*)/.exec(uri)?.[1];
  if (authority === undefined || /[\\\s]/.test(authority) || authority.split('@').length > 2) {
    throw new Error('The stream address is not clear about which camera it points to');
  }
  const login = `${encodeURIComponent(credentials.username)}:${encodeURIComponent(credentials.password)}`;
  return uri.replace(/^(\w+:\/\/)(?:[^@/?#\\]*@)?/, `$1${login}@`);
}
