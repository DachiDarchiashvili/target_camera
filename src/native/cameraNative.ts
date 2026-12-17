import { requireOptionalNativeModule } from 'expo';

type CameraNative = {
  /** Sends `message` to the ONVIF discovery group and returns every reply heard within `timeoutMs`. */
  probeOnvif(message: string, timeoutMs: number): Promise<string[]>;
};

/** Null where the native module is not built in, such as Expo Go. */
export const cameraNative = requireOptionalNativeModule<CameraNative>('CameraNative');
