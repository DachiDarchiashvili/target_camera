import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { TouchSurface } from '@/components/TouchSurface';
import { Colors, Fonts } from '@/constants/theme';
import { bulletMm, caliberName } from '@/domain/calibers';
import type { Point } from '@/domain/geometry';
import { groupHits } from '@/domain/grouping';
import { pickHit } from '@/domain/hits';
import { warpFor } from '@/domain/calibration';
import { useCapture } from '@/hooks/useCapture';
import { useDetection } from '@/hooks/useDetection';
import { useAppStore } from '@/store/AppStore';

const DETECTION_TEXT = {
  off: 'starting detection',
  learning: 'learning the clean target',
  watching: 'watching for holes',
  paused: 'paused, something moved',
} as const;

const HIT_RADIUS = 22;
const ZOOM = 2.5;
const INSET = 110;

export default function LiveScreen() {
  useKeepAwake();
  const { state, dispatch, camera } = useAppStore();
  const window = useWindowDimensions();
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<'add' | 'move' | null>(null);
  const [asking, setAsking] = useState(false);

  const { setup, calibration, log, perGroup } = state;
  // A real camera: the target cut out of the picture and straightened, refreshed about twice a second.
  const photo = useCapture(camera, calibration ? warpFor(calibration) : undefined, 600);
  // Holes are found on the real camera; clearing the board starts a fresh reference picture.
  const detection = useDetection(
    camera,
    calibration,
    setup ? bulletMm(setup.caliberId, setup.customMm) : null,
    state.strings.length,
    (point) => dispatch({ type: 'hitAdded', point }),
  );
  if (!setup || !calibration) return <Redirect href="/" />;

  const maxSize = Math.min(window.width - 32, 480, window.height * 0.45);
  const view = targetViewSize(calibration, maxSize);
  const hits = log.hits;
  // A selected hit can disappear through undo or clear.
  const index = hits.findIndex((h) => h.id === selected);
  const hit = index >= 0 ? hits[index] : null;
  const groups = groupHits(hits, perGroup, setup.distanceM).reverse();

  const deselect = () => {
    setSelected(null);
    setMode(null);
  };
  const tap = (p: Point) => {
    const at = { x: p.x / view.scale, y: p.y / view.scale };
    if (mode === 'add') {
      dispatch({ type: 'hitAdded', point: at });
      setMode(null);
    } else if (mode === 'move' && hit) {
      dispatch({ type: 'hitMoved', id: hit.id, point: at });
      setMode(null);
    } else {
      setSelected(pickHit(hits, at, HIT_RADIUS / view.scale, selected));
    }
  };

  const hint =
    mode === 'add' ? 'Tap the target where the hole is.'
    : mode === 'move' ? 'Tap the new position.'
    : hit ? `Shot ${index + 1} selected.`
    : hits.length ? 'Tap a hit to edit it. White ring: newest.'
    : 'Reference photo taken.';

  return (
    <Screen
      header={
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" style={styles.title}>
              {setup.distanceM} m · {caliberName(setup.caliberId, setup.customMm)}
            </Text>
            <Text style={styles.status}>{camera.capture ? `● Live video · ${DETECTION_TEXT[detection.status]}` : '● Simulated'}</Text>
          </View>
          <Pressable accessibilityRole="button" android_ripple={{ color: Colors.borderStrong }} onPress={() => router.push('/sessions')} style={styles.link}>
            <Text style={styles.linkText}>Sessions</Text>
          </Pressable>
        </View>
      }
      footer={
        <>
          <View style={styles.row}>
            <Text style={styles.stepperText}>New group every {perGroup} shots</Text>
            <View style={styles.stepperButton}>
              <Button label="−" accessibilityLabel="Fewer shots per group" onPress={() => dispatch({ type: 'perGroupChanged', perGroup: perGroup - 1 })} />
            </View>
            <View style={styles.stepperButton}>
              <Button label="+" accessibilityLabel="More shots per group" onPress={() => dispatch({ type: 'perGroupChanged', perGroup: perGroup + 1 })} />
            </View>
          </View>
          {hit ? (
            <View style={styles.row}>
              <Button flex={1} label="Delete" onPress={() => { dispatch({ type: 'hitDeleted', id: hit.id }); deselect(); }} />
              <Button flex={1} label="Move" onPress={() => setMode('move')} />
              <Button flex={1} label="Earlier" disabled={index === 0} onPress={() => dispatch({ type: 'hitReordered', id: hit.id, step: -1 })} />
              <Button flex={1} label="Later" disabled={index === hits.length - 1} onPress={() => dispatch({ type: 'hitReordered', id: hit.id, step: 1 })} />
            </View>
          ) : (
            <View style={styles.row}>
              <Button flex={1} label="Add hit" onPress={() => setMode('add')} />
              <Button flex={1} label="Undo" disabled={log.past.length === 0} onPress={() => { dispatch({ type: 'undone' }); deselect(); }} />
              <Button flex={1.4} variant="outlineAccent" label="Clear" onPress={() => setAsking(true)} />
            </View>
          )}
          <View style={styles.row}>
            <Button flex={1} label="Recalibrate" onPress={() => { deselect(); router.push('/calibrate/position'); }} />
            <Button flex={2} variant="primary" label="Sight correction" onPress={() => router.push('/sight')} />
          </View>
        </>
      }
    >
      <TouchSurface width={view.width} height={view.height} label="Corrected target with numbered hits" onTap={tap}>
        <TargetView calibration={calibration} scene={camera.scene} maxSize={maxSize} hits={hits} selectedId={selected} photo={photo.uri} />
      </TouchSurface>
      {hit && (
        <View pointerEvents="none" style={[styles.inset, hit.x * view.scale < INSET + 40 && hit.y * view.scale < INSET + 40 ? styles.right : styles.left]}>
          <View style={{ transform: [{ translateX: INSET / 2 - hit.x * view.scale * ZOOM }, { translateY: INSET / 2 - hit.y * view.scale * ZOOM }] }}>
            <TargetView calibration={calibration} scene={camera.scene} maxSize={maxSize * ZOOM} hits={hits} selectedId={selected} photo={photo.uri} />
          </View>
        </View>
      )}
      <View style={styles.hintRow}>
        <Text style={styles.hint}>{hint}</Text>
        {!camera.capture && <Button label="Test shot" onPress={camera.fireTestShot} />}
      </View>
      {hits.length === 0 && <Text style={styles.empty}>No hits yet. Shoot when the range is clear.</Text>}
      {groups.map((g) => (
        <View key={g.number} style={styles.group}>
          <View>
            <Text style={styles.groupName}>Group {g.number}</Text>
            <Text style={styles.small}>{g.hits.length} of {perGroup} shots</Text>
          </View>
          <View style={styles.groupSize}>
            <Text style={styles.moa}>{g.moa === null ? '—' : `${g.moa.toFixed(2)} MOA`}</Text>
            <Text style={styles.small}>{g.sizeMm === null ? 'needs 2 shots' : `${Math.round(g.sizeMm)} mm`}</Text>
          </View>
        </View>
      ))}

      <BottomSheet visible={asking} onClose={() => setAsking(false)} title="Clear and keep shooting?">
        <Text style={styles.sheetMuted}>
          Patched or replaced your paper? Step away from the target first. The app then takes a new
          reference photo, so taped holes are not counted.
        </Text>
        <Text style={styles.sheetText}>
          Your {hits.length} hits are saved in Sessions. Numbering restarts at 1. Calibration stays.
        </Text>
        <Button variant="primary" label="Target is ready: clear" onPress={() => { dispatch({ type: 'cleared' }); deselect(); setAsking(false); }} />
        <Button label="Cancel" onPress={() => setAsking(false)} />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  headerText: { flex: 1 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 18 },
  status: { color: Colors.ok, fontFamily: Fonts.body, fontSize: 12 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  linkText: { color: Colors.accent, fontFamily: Fonts.semibold, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperText: { flex: 1, color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  stepperButton: { width: 52 },
  inset: {
    position: 'absolute',
    top: 8,
    width: INSET,
    height: INSET,
    borderRadius: INSET / 2,
    borderWidth: 2,
    borderColor: Colors.accent,
    overflow: 'hidden',
    alignItems: 'flex-start',
  },
  left: { left: 28 },
  right: { right: 28 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hint: { flex: 1, color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  empty: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.borderStrong,
    color: Colors.muted,
    fontFamily: Fonts.body,
    textAlign: 'center',
  },
  group: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  groupName: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  groupSize: { alignItems: 'flex-end' },
  moa: { color: Colors.accent, fontFamily: Fonts.heading, fontSize: 20 },
  small: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  sheetMuted: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 14 },
  sheetText: { color: Colors.text, fontFamily: Fonts.body, fontSize: 14 },
});
