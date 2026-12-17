import type { Point, Size } from '@/domain/geometry';
import type { Credentials } from '@/onvif/security';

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

export interface CameraSource {
  /** Size of a captured frame in pixels. */
  frame: Size;
  /** Runs the automatic connection steps. Returns a cancel function. */
  connect(on: (update: StepUpdate) => void, credentials?: Credentials): () => void;
  connectManual(details: ManualDetails, on: (update: StepUpdate) => void): () => void;
  /** Reports each new bullet hole in frame pixels. Returns an unsubscribe function. */
  onHit(listener: (framePoint: Point) => void): () => void;
}
