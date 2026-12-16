import { afterEach, describe, expect, it, vi } from 'vitest';

import { getThirdPartyServiceConfig } from '@/config/third-party-services';

afterEach(() => vi.unstubAllEnvs());

describe('third-party service config', () => {
  it('treats blank values as unset', () => {
    vi.stubEnv('EXPO_PUBLIC_MAPS_API_KEY', '  ');
    expect(getThirdPartyServiceConfig('maps')).toEqual({ apiKey: null, isConfigured: false });
  });

  it('marks a service configured when its value is present', () => {
    vi.stubEnv('EXPO_PUBLIC_MAPS_API_KEY', ' key ');
    expect(getThirdPartyServiceConfig('maps')).toEqual({ apiKey: 'key', isConfigured: true });
  });
});
