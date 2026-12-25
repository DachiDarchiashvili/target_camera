import Svg, { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';

/** The app's sighting mark. */
export function Logo({ size = 120, hits = true }: { size?: number; hits?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Circle cx={60} cy={60} r={56} fill="none" stroke={Colors.border} strokeWidth={1.5} />
      <Circle cx={60} cy={60} r={38} fill="none" stroke={Colors.borderStrong} strokeWidth={1.5} />
      <Circle cx={60} cy={60} r={20} fill="none" stroke={Colors.accent} strokeWidth={2} />
      <Path d="M60 0v34M60 86v34M0 60h34M86 60h34" stroke={Colors.accent} strokeWidth={2} />
      {hits && (
        <>
          <Circle cx={66} cy={55} r={5} fill={Colors.hit} />
          <Circle cx={55} cy={66} r={5} fill={Colors.hit} fillOpacity={0.55} />
        </>
      )}
    </Svg>
  );
}
