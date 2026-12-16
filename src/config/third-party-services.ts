type PublicServiceKey =
  | 'api'
  | 'analytics'
  | 'maps';

type PublicServiceConfig = {
  apiKey: string | null;
  isConfigured: boolean;
};

type ApiServiceConfig = PublicServiceConfig & {
  baseUrl: string | null;
};

export type ThirdPartyServicesConfig = {
  api: ApiServiceConfig;
  analytics: PublicServiceConfig;
  maps: PublicServiceConfig;
};

export type ThirdPartyServicesConfigProvider = {
  getConfig: () => ThirdPartyServicesConfig;
};

const emptyToNull = (value: string | undefined): string | null => {
  if (!value) {
    return null;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : null;
};

const createPublicServiceConfig = (
  apiKey: string | undefined,
): PublicServiceConfig => {
  const normalizedApiKey = emptyToNull(apiKey);

  return {
    apiKey: normalizedApiKey,
    isConfigured: normalizedApiKey !== null,
  };
};

const expoEnvConfigProvider: ThirdPartyServicesConfigProvider = {
  getConfig: () => {
    const apiBaseUrl = emptyToNull(process.env.EXPO_PUBLIC_API_BASE_URL);
    const apiKey = emptyToNull(process.env.EXPO_PUBLIC_API_KEY);

    return {
      api: {
        baseUrl: apiBaseUrl,
        apiKey,
        isConfigured: apiBaseUrl !== null && apiKey !== null,
      },
      analytics: createPublicServiceConfig(
        process.env.EXPO_PUBLIC_ANALYTICS_API_KEY,
      ),
      maps: createPublicServiceConfig(process.env.EXPO_PUBLIC_MAPS_API_KEY),
    };
  },
};

let activeConfigProvider = expoEnvConfigProvider;

export const setThirdPartyServicesConfigProvider = (
  provider: ThirdPartyServicesConfigProvider,
) => {
  activeConfigProvider = provider;
};

export const resetThirdPartyServicesConfigProvider = () => {
  activeConfigProvider = expoEnvConfigProvider;
};

export const getThirdPartyServicesConfig = () => {
  return activeConfigProvider.getConfig();
};

export const getThirdPartyServiceConfig = <ServiceKey extends PublicServiceKey>(
  serviceKey: ServiceKey,
) => {
  return getThirdPartyServicesConfig()[serviceKey];
};
