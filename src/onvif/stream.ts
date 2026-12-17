import type { Credentials } from './security';

/** The stream address with a login in it, which is how the video player signs in. */
export function withCredentials(uri: string, credentials: Credentials | null): string {
  if (!credentials) return uri;
  const login = `${encodeURIComponent(credentials.username)}:${encodeURIComponent(credentials.password)}`;
  return uri.replace(/^(\w+:\/\/)(?:[^@/?#\\]*@)?/, `$1${login}@`);
}
