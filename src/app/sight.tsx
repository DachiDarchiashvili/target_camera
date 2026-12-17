import { Redirect, router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { TouchSurface } from '@/components/TouchSurface';
import { Colors, Fonts } from '@/constants/theme';
import { groupHits, sightGroup } from '@/domain/grouping';
import { sightCorrection, type ClickUnit } from '@/domain/sight';
import { useAppStore } from '@/store/AppStore';

const UNITS: { value: ClickUnit; label: string }[] = [
  { value: 'moa', label: '1/4 MOA' },
  { value: 'mrad', label: '0.1 MRAD' },
];

export default function SightScreen() {
  const { state, dispatch, camera } = useAppStore();
  const window = useWindowDimensions();
  const { setup, calibration, log, perGroup, clickUnit } = state;
  if (!setup || !calibration) return <Redirect href="/" />;

  const back = <Button variant="primary" label="Back to live view" onPress={() => router.back()} />;
  const group = sightGroup(groupHits(log.hits, perGroup, setup.distanceM), perGroup);
  if (!group) {
    return (
      <Screen title="Sight correction" subtitle="Simulated" footer={back}>
        <Text style={styles.muted}>Shoot a group first.</Text>
      </Screen>
    );
  }

  const maxSize = Math.min(window.width - 60, 420, window.height * 0.4);
  const { width, height, scale } = targetViewSize(calibration, maxSize);
  const aim = state.aim ?? { x: calibration.widthCm * 5, y: calibration.heightCm * 5 };
  const result = sightCorrection(group.centre, aim, setup.distanceM, clickUnit);
  const from = { x: aim.x * scale, y: aim.y * scale };
  const to = { x: group.centre.x * scale, y: group.centre.y * scale };

  return (
    <Screen
      title="Sight correction"
      subtitle={`Group ${group.number} · ${group.hits.length} ${group.hits.length === 1 ? 'shot' : 'shots'} · ${setup.distanceM} m · Simulated`}
      footer={back}
    >
      <TouchSurface
        width={width}
        height={height}
        label={`Tap to set the aim point. Group centre is ${describe(result.right, result.low)} of it.`}
        onTap={(p) => dispatch({ type: 'aimSet', point: { x: p.x / scale, y: p.y / scale } })}
      >
        <TargetView
          calibration={calibration}
          scene={camera.scene}
          maxSize={maxSize}
          hits={group.hits}
          firstNumber={(group.number - 1) * perGroup + 1}
        >
          <Path d={`M${from.x} ${from.y}L${to.x} ${to.y}`} stroke={Colors.accent} strokeWidth={3} strokeDasharray="6 4" />
          <Circle cx={from.x} cy={from.y} r={9} fill="none" stroke={Colors.accent} strokeWidth={2} />
          <Path d={`M${from.x - 14} ${from.y}h28M${from.x} ${from.y - 14}v28`} stroke={Colors.accent} strokeWidth={2} />
          <Circle cx={to.x} cy={to.y} r={7} fill={Colors.accent} stroke="#000" strokeWidth={2} />
        </TargetView>
      </TouchSurface>
      <Text style={styles.caption}>
        Group centre: {describe(result.right, result.low)}. Tap the target to set your aim point.
      </Text>
      <View style={styles.cards}>
        {[result.windage, result.elevation].map((c, i) => (
          <View key={i} style={styles.card}>
            <Text style={styles.clicks}>{c.clicks}</Text>
            <Text style={styles.direction}>clicks {c.direction}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.muted}>Scope click value</Text>
      <Segmented options={UNITS} value={clickUnit} onChange={(unit) => dispatch({ type: 'clickUnitSet', unit })} />
    </Screen>
  );
}

const describe = (right: number, low: number) =>
  `${Math.round(Math.abs(right))} mm ${right < 0 ? 'left' : 'right'}, ` +
  `${Math.round(Math.abs(low))} mm ${low < 0 ? 'high' : 'low'}`;

const styles = StyleSheet.create({
  muted: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  caption: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13, textAlign: 'center' },
  cards: { flexDirection: 'row', gap: 10 },
  card: {
    flex: 1,
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accent,
    backgroundColor: Colors.surface,
  },
  clicks: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 38 },
  direction: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
});
