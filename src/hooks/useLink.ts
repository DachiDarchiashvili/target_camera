import { useEffect, useState } from 'react';

import type { Link } from '@/camera/reconnect';
import type { CameraSource } from '@/camera/types';

const LIVE: Link = { state: 'live' };

/** Whether the camera's video is playing or being brought back. Always live for a simulated camera. */
export function useLink(camera: CameraSource): Link {
  const [link, setLink] = useState<Link>(LIVE);
  useEffect(() => camera.onLink?.(setLink), [camera]);
  return link;
}
