import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Colors } from '@/constants/theme';
import type { Point } from '@/domain/geometry';
import type { HitEffect } from '@/store/reducer';

const PULSES = 3;
const PULSE_MS = 800;
const SIZE = 44;
const SMOKE_MS = 1100;
/** The smoke: each puff's size, where it drifts to and how late it starts. */
const PUFFS = [
  { r: 7, x: -8, y: -18, delay: 0 },
  { r: 6, x: 9, y: -14, delay: 40 },
  { r: 9, x: 7, y: -24, delay: 60 },
  { r: 11, x: -1, y: -32, delay: 120 },
  { r: 6, x: -13, y: -28, delay: 180 },
];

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

/** Three yellow pulses and a puff of smoke, or a still ring for the same time with reduced motion. Plays once when mounted. */
export function HitPulse({ at, markScale = 1, onEnd }: Props) {
  const still = useReducedMotion();
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    const timer = setTimeout(() => end(), PULSES * PULSE_MS);
    return () => clearTimeout(timer);
  }, []);
  const size = SIZE * markScale;
  return (
    <>
      {!still && <Smoke at={at} markScale={markScale} />}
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
    </>
  );
}

function Smoke({ at, markScale }: { at: Point; markScale: number }) {
  return PUFFS.map((p, i) => {
    const r = p.r * markScale;
    return (
      <Animated.View
        key={i}
        pointerEvents="none"
        style={[
          styles.puff,
          {
            left: at.x - r,
            top: at.y - r,
            width: 2 * r,
            height: 2 * r,
            borderRadius: r,
            animationName: {
              from: { opacity: 0.75, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.4 }] },
              to: {
                opacity: 0,
                transform: [{ translateX: p.x * markScale }, { translateY: p.y * markScale }, { scale: 1.8 }],
              },
            },
            animationDelay: p.delay,
          },
        ]}
      />
    );
  });
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderColor: Colors.accent },
  // Unseen until its animation starts, and again once it is over.
  puff: {
    position: 'absolute',
    backgroundColor: Colors.smoke,
    opacity: 0,
    animationDuration: SMOKE_MS,
    animationTimingFunction: 'ease-out',
  },
  pulsing: {
    animationName: ping,
    animationDuration: PULSE_MS,
    animationIterationCount: PULSES,
    animationTimingFunction: 'ease-out',
    animationFillMode: 'forwards',
  },
});
