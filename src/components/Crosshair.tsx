import { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import type { Point } from '@/domain/geometry';

type Props = {
  /** In millimetres from the target's top-left. */
  at: Point;
  /** View pixels per millimetre. */
  scale: number;
  dashed?: boolean;
  /** Scales the mark itself, not where it is. */
  markScale?: number;
};

/** The aim point: a ring with a cross, drawn inside a TargetView. */
export function Crosshair({ at, scale, dashed, markScale = 1 }: Props) {
  const x = at.x * scale;
  const y = at.y * scale;
  const arm = 15 * markScale;
  const stroke = 2 * markScale;
  return (
    <>
      <Circle
        cx={x}
        cy={y}
        r={9 * markScale}
        fill="none"
        stroke={Colors.accent}
        strokeWidth={stroke}
        strokeDasharray={dashed ? `${4 * markScale} ${3 * markScale}` : undefined}
      />
      <Path d={`M${x - arm} ${y}h${2 * arm}M${x} ${y - arm}v${2 * arm}`} stroke={Colors.accent} strokeWidth={stroke} />
    </>
  );
}
