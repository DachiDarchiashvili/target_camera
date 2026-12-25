import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Circle, Path } from 'react-native-svg';

import { Button } from '@/components/Button';
import { Crosshair } from '@/components/Crosshair';
import { ScopeClick } from '@/components/ScopeClick';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { Zoomable } from '@/components/Zoomable';
import { Colors, Fonts } from '@/constants/theme';
import { targetCentre } from '@/domain/calibration';
import type { Point } from '@/domain/geometry';
import { groupHits, sightGroup } from '@/domain/grouping';
import { LIVE_MARGIN, longestSide } from '@/domain/liveLayout';
import { aimForShot, aimPlan, sightCorrection } from '@/domain/sight';
import { splitFor } from '@/domain/split';
import { describeCorrection } from '@/domain/sightText';
import { useHeldTap } from '@/hooks/useHeldTap';
import { useAppStore } from '@/store/AppStore';

type Tab = 'correction' | 'aim';
const TABS: { value: Tab; label: string }[] = [
  { value: 'correction', label: 'Correction' },
  { value: 'aim', label: 'Set aim' },
];
/** The most the target window takes of the screen's height, so what is under it stays in sight. */
const WINDOW_SHARE = 0.42;
/** Widest target window, for tablets. */
const WINDOW_MAX = 420;

export default function SightScreen() {
  const { state, dispatch, camera } = useAppStore();
  const screen = useWindowDimensions();
  // The picture that was on the live screen when this one was opened. It is never refreshed here.
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const [tab, setTab] = useState<Tab>('correction');
  const heldTap = useHeldTap();
  const { setup, calibration, log, perGroup, aims, click, sizeMarks } = state;
  if (!setup || !calibration) return <Redirect href="/" />;

  const source = photo ? 'Frozen camera frame' : camera.scene ? 'Simulated' : 'No picture';
  const plan = aimPlan(aims, log.hits);
  const group = sightGroup(groupHits(log.hits, perGroup, setup.distanceM, splitFor(log.hits, aims, sizeMarks)));
  const subtitle = group
    ? `Group ${group.number} · ${group.hits.length} ${group.hits.length === 1 ? 'shot' : 'shots'} · ${setup.distanceM} m · ${source}`
    : `${setup.distanceM} m · ${source}`;

  const width = Math.min(screen.width - 2 * LIVE_MARGIN, WINDOW_MAX);
  const view = { width, height: Math.min(width, screen.height * WINDOW_SHARE) };
  const maxSize = longestSide({ width: calibration.widthCm, height: calibration.heightCm }, view);
  const content = targetViewSize(calibration, maxSize);
  const inView = (p: Point): Point => ({ x: p.x * content.scale, y: p.y * content.scale });

  const centre = targetCentre(calibration);
  // The aim the shown group was shot at, set before its first shot.
  const aim = group ? aimForShot(plan, group.start, centre) : centre;
  const result = group ? sightCorrection(group.centre, aim, setup.distanceM, click) : null;
  const text = result ? describeCorrection(result, click) : null;
  // What a tap on Set aim changes: the aim of the next shot, which then starts a new group.
  const aimNext = aimForShot(plan, log.hits.length, centre);
  const aiming = tab === 'aim';

  const setAim = (point: Point) => dispatch({ type: 'aimSet', point });
  const changeTab = (next: Tab) => {
    heldTap.drop();
    setTab(next);
  };

  return (
    <Screen
      title="Sight adjustment"
      subtitle={subtitle}
      footer={<Button variant="primary" label="Back to live view" onPress={() => router.back()} />}
      fixed={
        <>
          <Segmented options={TABS} value={tab} onChange={changeTab} />
          {(aiming || group) && (
            <Zoomable
              view={view}
              content={content}
              label={
                aiming || !text
                  ? 'Target. Tap where you are aiming. Pinch or double tap to zoom, drag to move.'
                  : `Target. Group centre is ${text.miss} of the aim point. Pinch or double tap to zoom, drag to move.`
              }
              onTap={
                aiming
                  ? (p) => heldTap.hold(() => setAim({ x: p.x / content.scale, y: p.y / content.scale }))
                  : undefined
              }
              onDoubleTap={heldTap.drop}
            >
              {(zoom) => (
                <TargetView
                  calibration={calibration}
                  scene={camera.scene}
                  maxSize={maxSize}
                  hits={log.hits}
                  photo={photo ?? null}
                  markScale={1 / zoom}
                >
                  {aiming ? (
                    <Crosshair at={aimNext} scale={content.scale} markScale={1 / zoom} />
                  ) : (
                    group && (
                      <>
                        <Path
                          d={`M${inView(aim).x} ${inView(aim).y}L${inView(group.centre).x} ${inView(group.centre).y}`}
                          stroke={Colors.accent}
                          strokeWidth={3 / zoom}
                          strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                        />
                        <Crosshair at={aim} scale={content.scale} markScale={1 / zoom} />
                        <Circle
                          cx={inView(group.centre).x}
                          cy={inView(group.centre).y}
                          r={7 / zoom}
                          fill={Colors.accent}
                          stroke="#000"
                          strokeWidth={2 / zoom}
                        />
                      </>
                    )
                  )}
                </TargetView>
              )}
            </Zoomable>
          )}
        </>
      }
    >
      {aiming ? (
        <>
          <Text style={styles.caption}>Tap where you are aiming. Starts a new group.</Text>
          <Button
            label="Aim at the centre"
            onPress={() => {
              heldTap.drop();
              setAim(centre);
            }}
          />
        </>
      ) : result && text ? (
        <>
          <Text style={styles.caption}>Group centre: {text.miss}</Text>
          <View style={styles.cards}>
            {[result.windage, result.elevation].map((c, i) => (
              <View key={i} style={styles.card}>
                <Text style={styles.clicks}>{c.clicks}</Text>
                <Text style={styles.direction}>{c.clicks === 0 ? 'no change' : `clicks ${c.direction}`}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.caption}>{text.angle}</Text>
          <ScopeClick value={click} onChange={(value) => dispatch({ type: 'clickSet', click: value })} />
        </>
      ) : (
        <Text style={styles.muted}>Shoot a group first.</Text>
      )}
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
