import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import type { Point } from '@/domain/geometry';
import type { HitEffect } from '@/store/reducer';

const PULSES = 3;
const PULSE_MS = 800;
const SIZE = 44;

const ping = {
  from: { transform: [{ scale: 0.45 }], opacity: 1 },
  to: { transform: [{ scale: 1.6 }], opacity: 0 },
};

/** The detected hit to pulse, if one arrived while the calling screen exists and its pulse is not over. */
export function useHitPulse(detectedId: number | null, effect: HitEffect) {
  const [seen, setSeen] = useState(detectedId);
  const [id, setId] = useState<number | null>(null);
  if (detectedId !== seen) {
    setSeen(detectedId);
    setId(effect === 'off' ? null : detectedId);
  }
  return { id, end: () => setId(null) };
}

type Props = {
  /** The centre, in the parent's coordinates. */
  at: Point;
  /** Scales the ring; 1 / zoom keeps its size on screen inside a Zoomable. */
  markScale?: number;
  onEnd: () => void;
};

/** Three yellow pulses, or a still ring for the same time with reduced motion. Plays once when mounted. */
export function HitPulse({ at, markScale = 1, onEnd }: Props) {
  const still = useReducedMotion();
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    const timer = setTimeout(() => end(), PULSES * PULSE_MS);
    return () => clearTimeout(timer);
  }, []);
  const size = SIZE * markScale;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          left: at.x - size / 2,
          top: at.y - size / 2,
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 4 * markScale,
        },
        !still && styles.pulsing,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderColor: Colors.accent },
  pulsing: {
    animationName: ping,
    animationDuration: PULSE_MS,
    animationIterationCount: PULSES,
    animationTimingFunction: 'ease-out',
    animationFillMode: 'forwards',
  },
});
