import { t } from '@/i18n';

/** A failure as the native module reports it. */
export type NativeFailure = { code?: string; message: string; seconds?: number | null };

/** The failures our own native code words, by their code (`AppError.kt`). */
const KEYS = {
  E_VIDEO_APP_NOT_READY: 'camera.appNotReady',
  E_VIDEO_NOT_STARTED: 'camera.videoNotStarted',
  E_VIDEO_NOT_PLAYING: 'camera.videoNotPlaying',
  E_VIDEO_UNPLAYABLE: 'camera.videoUnplayable',
  E_VIDEO_NO_SIZE: 'camera.noPictureSize',
  E_VIDEO_NO_FRAMES: 'camera.noVideo',
  E_VIDEO_STALLED: 'camera.stalled',
  E_VIDEO_BEHIND: 'camera.behind',
  E_VIDEO_STOPPED: 'camera.videoStopped',
  E_NO_NEW_PICTURE: 'camera.noNewPicture',
  E_NO_PICTURE: 'camera.noFrame',
  E_GRAY_SIZE: 'camera.graySizeUnusable',
  E_TARGET_SHAPE: 'camera.targetShape',
} as const;

const isOurs = (code: string | undefined): code is keyof typeof KEYS =>
  code !== undefined && Object.hasOwn(KEYS, code);

/** Our own failures in the chosen language; anything from Android, the player or the camera as it is. */
export function nativeMessage({ code, message, seconds }: NativeFailure): string {
  return isOurs(code) ? t(KEYS[code], { seconds }) : message;
}

/** Waits for a native call, putting its failure into words. */
export async function worded<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    throw new Error(nativeMessage(error as Error & NativeFailure), { cause: error });
  }
}
