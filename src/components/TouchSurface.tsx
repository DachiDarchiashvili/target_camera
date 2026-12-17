import { useRef, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import type { Point } from '@/domain/geometry';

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
const at = ({ nativeEvent }: GestureResponderEvent): Point => ({
  x: nativeEvent.locationX,
  y: nativeEvent.locationY,
});

/** Reports touches in the view's own coordinates. */
export function TouchSurface({ width, height, onStart, onMove, onEnd, onTap, label, children }: Props) {
  const start = useRef<Point | null>(null);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.root, { width, height }]}
      onStartShouldSetResponder={() => true}
      // Keeps a surrounding ScrollView from taking over a drag.
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        start.current = at(e);
        onStart?.(start.current);
      }}
      onResponderMove={(e) => onMove?.(at(e))}
      onResponderRelease={(e) => {
        const from = start.current;
        const to = at(e);
        if (from && Math.hypot(to.x - from.x, to.y - from.y) <= TAP_SLOP) onTap?.(to);
        onEnd?.();
      }}
      onResponderTerminate={() => onEnd?.()}
    >
      {/* Touches land on the surface itself, so locationX/Y are relative to it. */}
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'center', borderRadius: 12, overflow: 'hidden' },
});
