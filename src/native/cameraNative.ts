import { requireOptionalNativeModule } from 'expo';

import { waitWith } from '@/timers';

import type { NativeFailure } from './nativeErrors';

type Subscription = { remove(): void };

type CameraNative = {
  /** Sends `message` to the ONVIF discovery group and returns every reply heard within `timeoutMs`. */
  probeOnvif(message: string, timeoutMs: number): Promise<string[]>;
  /**
   * Plays an RTSP stream and resolves when the first frame arrives. Sizes of 0 mean unknown.
   * Starting a stream stops any earlier one.
   */
  startStream(url: string, expectedWidth: number, expectedHeight: number): Promise<{ width: number; height: number }>;
  stopStream(): Promise<void>;
  /** Lets the stream's sound be heard or not. Holds for later streams too. Off at first. */
  setStreamAudio(on: boolean): Promise<void>;
  /** Whether the playing stream carries sound. */
  streamHasAudio(): Promise<boolean>;
  /** A short beep for a new hit. */
  playBeep(): Promise<void>;
  /**
   * Saves the next frame as a JPEG. With `src`, `dst` (8 numbers each: four points) and an output size,
   * the picture is warped so `src` lands on `dst`. Empty lists and size 0 mean the whole frame.
   */
  captureFrame(
    src: number[],
    dst: number[],
    outWidth: number,
    outHeight: number,
  ): Promise<{ uri: string; width: number; height: number }>;
  /**
   * The next frame as raw 8-bit grey, `outWidth × outHeight` bytes row by row. Same warp rules as
   * `captureFrame`; with no warp the whole frame is scaled to the output size.
   */
  captureGray(src: number[], dst: number[], outWidth: number, outHeight: number): Promise<Uint8Array>;
  /** Saves the shooting snapshot (JSON text) where the Biallistics content provider can read it. */
  publishState(json: string): Promise<void>;
  /**
   * Keeps the app running off the screen, under a notification with these words. Call again to change
   * them. The first call needs the app on the screen. `channelName` is what Android's settings call
   * this kind of notification, and `stopLabel` is its button.
   */
  showWatching(title: string, text: string, channelName: string, stopLabel: string): Promise<void>;
  endWatching(): Promise<void>;
  /** Resolves after `ms`, also in the background, where JavaScript timers can stop. */
  wait(ms: number): Promise<void>;
  /** Leaves the app without closing its screen, however the app was opened. */
  moveToBackground(): Promise<void>;
  /** `onStreamLost` fires once when a playing stream stops sending pictures or fails. */
  addListener(eventName: 'onStreamLost', listener: (event: NativeFailure) => void): Subscription;
  /** `onWatchStopped` fires when the user ends the session from the notification or the recent apps. */
  addListener(eventName: 'onWatchStopped', listener: () => void): Subscription;
};

/** Null where the native module is not built in, such as Expo Go. */
export const cameraNative = requireOptionalNativeModule<CameraNative>('CameraNative');

if (cameraNative) waitWith((ms) => cameraNative.wait(ms));
