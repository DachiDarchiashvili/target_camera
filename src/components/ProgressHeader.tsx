import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';

import { Colors, Fonts } from '@/constants/theme';

const STEPS = ['Connect', 'Setup', 'Calibrate', 'Shoot'];
const X = [36, 142, 248, 354];
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function Pulse({ cx }: { cx: number }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    if (!reduceMotion) opacity.set(withRepeat(withTiming(0.05, { duration: 900 }), -1, true));
  }, [opacity, reduceMotion]);
  const animatedProps = useAnimatedProps(() => ({ strokeOpacity: opacity.get() }));
  return (
    <AnimatedCircle
      cx={cx}
      cy={26}
      r={19}
      fill="none"
      stroke={Colors.accent}
      strokeWidth={2}
      animatedProps={animatedProps}
    />
  );
}

export function ProgressHeader({ step }: { step: 0 | 1 | 2 | 3 }) {
  return (
    <View
      accessible
      accessibilityLabel={`Progress: step ${step + 1} of 4, ${STEPS[step]}`}
      style={styles.root}
    >
      <Svg width="100%" height={72} viewBox="0 0 390 72">
        <Path d="M36 26H354" stroke={Colors.border} strokeWidth={3} />
        <Path d={`M36 26H${X[step]}`} stroke={Colors.accent} strokeWidth={3} />
        <Pulse cx={X[step]} />
        {STEPS.map((name, i) => (
          <Step key={name} name={name} x={X[i]} state={i < step ? 'done' : i === step ? 'current' : 'ahead'} />
        ))}
      </Svg>
    </View>
  );
}

function Step({ name, x, state }: { name: string; x: number; state: 'done' | 'current' | 'ahead' }) {
  return (
    <>
      <Circle
        cx={x}
        cy={26}
        r={13}
        fill={state === 'done' ? Colors.accent : Colors.background}
        stroke={state === 'ahead' ? Colors.borderStrong : Colors.accent}
        strokeWidth={state === 'ahead' ? 2 : 3}
      />
      {state === 'done' && (
        <Path d={`M${x - 6} 26l4 4 8-8`} fill="none" stroke={Colors.onAccent} strokeWidth={2.5} />
      )}
      {state === 'current' && <Circle cx={x} cy={26} r={5} fill={Colors.accent} />}
      <SvgText
        x={x}
        y={62}
        textAnchor="middle"
        fontSize={12}
        fontFamily={Fonts.body}
        fill={state === 'ahead' ? Colors.muted : Colors.text}
      >
        {name}
      </SvgText>
    </>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'center', width: '100%', maxWidth: 480 },
});
