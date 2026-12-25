import type { Point, Size } from '@/domain/geometry';
import type { Warp } from '@/domain/calibration';
import type { Grey } from '@/domain/grey';
import type { Credentials } from '@/onvif/security';

import type { Link } from './reconnect';
import type { Scene } from './scene';

export type StepId = 'saved' | 'discover' | 'login' | 'video';
export type StepStatus = 'waiting' | 'working' | 'done' | 'failed';
export type StepUpdate = {
  id: StepId;
  status: StepStatus;
  detail: string;
  /** The camera wants a user name and password. */
  needsLogin?: boolean;
};
export type ManualDetails = { address: string; username: string; password: string };

export type CapturedFrame = { uri: string; width: number; height: number };

export interface CameraSource {
  /** Size of a captured frame in pixels. */
  readonly frame: Size;
  /** The simulated target, drawn where a real camera's picture would be. Null for a real camera. */
  readonly scene: Scene | null;
  /**
   * The next real picture from the camera, as an image file. With a warp, the target cut out of the
   * frame. Absent while the camera is simulated.
   */
  capture?: (warp?: Warp) => Promise<CapturedFrame>;
  /**
   * The next real picture as 8-bit grey, the target cut out and straightened to `warp.outWidth × warp.outHeight`.
   * Absent while the camera is simulated.
   */
  captureGray?: (warp: Warp) => Promise<Grey>;
  /** Reports a playing video being lost and coming back by itself. Absent while the camera is simulated. */
  onLink?: (listener: (link: Link) => void) => () => void;
  /** Tries to bring a lost video back now. */
  retryNow?: () => void;
  /** Ends the video until `resume`. */
  stop?: () => void;
  resume?: () => void;
  /** Adds a simulated bullet hole. Absent for a real camera. */
  fireTestShot?: () => void;
  /** Ends the video and forgets the camera and its stored login. */
  forget(): void;
  /** Ends everything; the camera is not used again. */
  dispose(): void;
  /** Runs the automatic connection steps. Returns a cancel function. */
  connect(on: (update: StepUpdate) => void, credentials?: Credentials): () => void;
  connectManual(details: ManualDetails, on: (update: StepUpdate) => void): () => void;
  /** Reports each new bullet hole in frame pixels. Returns an unsubscribe function. */
  onHit(listener: (framePoint: Point) => void): () => void;
}
