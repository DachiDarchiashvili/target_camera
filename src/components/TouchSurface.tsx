import { useRef, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import type { Point } from '@/domain/geometry';
import { localPoint, touchOrigin } from '@/domain/touch';

type Props = {
  width: number;
  height: number;
  onStart?: (p: Point) => void;
  onMove?: (p: Point) => void;
  onEnd?: () => void;
  onTap?: (p: Point) => void;
  label: string;
  children: ReactNode;
};

const TAP_SLOP = 10;

/** Reports touches in the view's own coordinates. */
export function TouchSurface({ width, height, onStart, onMove, onEnd, onTap, label, children }: Props) {
  const touch = useRef<{ origin: Point; start: Point } | null>(null);
  const at = ({ nativeEvent }: GestureResponderEvent) =>
    localPoint(touch.current!.origin, nativeEvent);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.root, { width, height }]}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        const origin = touchOrigin(e.nativeEvent);
        const start = localPoint(origin, e.nativeEvent);
        touch.current = { origin, start };
        onStart?.(start);
      }}
      onResponderMove={(e) => onMove?.(at(e))}
      onResponderRelease={(e) => {
        const from = touch.current!.start;
        const to = at(e);
        if (Math.hypot(to.x - from.x, to.y - from.y) <= TAP_SLOP) onTap?.(to);
        onEnd?.();
      }}
      onResponderTerminate={() => onEnd?.()}
    >
      {/* Touches must start on the surface itself for its origin to be measured. */}
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'center', borderRadius: 12, overflow: 'hidden' },
});
