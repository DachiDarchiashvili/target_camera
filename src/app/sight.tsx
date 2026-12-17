import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { Colors, Fonts } from '@/constants/theme';
import { groupHits, sightGroup } from '@/domain/grouping';
import { aimForShot, CLICK_PRESETS, clickLabel, sightCorrection } from '@/domain/sight';
import { describeCorrection } from '@/domain/sightText';
import { useAppStore } from '@/store/AppStore';

const optionsFor = (unit: 'mrad' | 'moa') =>
  CLICK_PRESETS.filter((c) => c.unit === unit).map((c) => ({ value: `${c.unit}-${c.value}`, label: clickLabel(c) }));
const MRAD_OPTIONS = optionsFor('mrad');
const MOA_OPTIONS = optionsFor('moa');

export default function SightScreen() {
  const { state, dispatch, camera } = useAppStore();
  const window = useWindowDimensions();
  // The picture that was on the live screen when Sight was pressed. It is never refreshed here.
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const { setup, calibration, log, perGroup, aims, click } = state;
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
  // The aim this group was shot at, set before its first shot.
  const centre = { x: calibration.widthCm * 5, y: calibration.heightCm * 5 };
  const aim = aimForShot(aims, (group.number - 1) * perGroup, centre);
  const result = sightCorrection(group.centre, aim, setup.distanceM, click);
  const text = describeCorrection(result, click);
  const pick = (key: string) => {
    const next = CLICK_PRESETS.find((c) => `${c.unit}-${c.value}` === key);
    if (next) dispatch({ type: 'clickSet', click: next });
  };
  const from = { x: aim.x * scale, y: aim.y * scale };
  const to = { x: group.centre.x * scale, y: group.centre.y * scale };

  return (
    <Screen
      title="Sight correction"
      subtitle={`Group ${group.number} · ${group.hits.length} ${group.hits.length === 1 ? 'shot' : 'shots'} · ${setup.distanceM} m · ${photo ? 'Frozen camera frame' : 'Simulated'}`}
      footer={back}
    >
      <View style={{ width, height, alignSelf: 'center' }} accessible accessibilityLabel={`Group centre is ${text.miss} of the aim point.`}>
        <TargetView
          calibration={calibration}
          scene={camera.scene}
          maxSize={maxSize}
          hits={log.hits}
          photo={photo ?? null}
        >
          <Path d={`M${from.x} ${from.y}L${to.x} ${to.y}`} stroke={Colors.accent} strokeWidth={3} strokeDasharray="6 4" />
          <Circle cx={from.x} cy={from.y} r={9} fill="none" stroke={Colors.accent} strokeWidth={2} />
          <Path d={`M${from.x - 14} ${from.y}h28M${from.x} ${from.y - 14}v28`} stroke={Colors.accent} strokeWidth={2} />
          <Circle cx={to.x} cy={to.y} r={7} fill={Colors.accent} stroke="#000" strokeWidth={2} />
        </TargetView>
      </View>
      <Text style={styles.caption}>
        Group centre: {text.miss}. The aim was set before this group; change it with Aim on the live view.
      </Text>
      <View style={styles.cards}>
        {[result.windage, result.elevation].map((c, i) => (
          <View key={i} style={styles.card}>
            <Text style={styles.clicks}>{c.clicks}</Text>
            <Text style={styles.direction}>{c.clicks === 0 ? 'no change' : `clicks ${c.direction}`}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.caption}>{text.angle}</Text>
      <Text style={styles.muted}>Scope click value: {clickLabel(click)}</Text>
      <Segmented options={MRAD_OPTIONS} value={click.unit === 'mrad' ? `mrad-${click.value}` : ''} onChange={pick} />
      <Segmented options={MOA_OPTIONS} value={click.unit === 'moa' ? `moa-${click.value}` : ''} onChange={pick} />
    </Screen>
  );
}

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
