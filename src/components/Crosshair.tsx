import { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';
import type { Point } from '@/domain/geometry';

type Props = {
  /** In millimetres from the target's top-left. */
  at: Point;
  /** View pixels per millimetre. */
  scale: number;
  dashed?: boolean;
};

/** The aim point: a ring with a cross, drawn inside a TargetView. */
export function Crosshair({ at, scale, dashed }: Props) {
  const x = at.x * scale;
  const y = at.y * scale;
  return (
    <>
      <Circle cx={x} cy={y} r={9} fill="none" stroke={Colors.accent} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <Path d={`M${x - 15} ${y}h30M${x} ${y - 15}v30`} stroke={Colors.accent} strokeWidth={2} />
    </>
  );
}
