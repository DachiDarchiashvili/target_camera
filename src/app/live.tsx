import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Circle, Path } from 'react-native-svg';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { ZoomView } from '@/components/ZoomView';
import { TouchSurface } from '@/components/TouchSurface';
import { Colors, Fonts } from '@/constants/theme';
import { bulletMm, caliberName } from '@/domain/calibers';
import type { Point } from '@/domain/geometry';
import { groupHits, highlighted } from '@/domain/grouping';
import { pickHit } from '@/domain/hits';
import { aimForShot, groupCorrections, nextAimShot } from '@/domain/sight';
import { describeCorrection } from '@/domain/sightText';
import { warpFor } from '@/domain/calibration';
import { useCapture } from '@/hooks/useCapture';
import { useDetection } from '@/hooks/useDetection';
import { useLink } from '@/hooks/useLink';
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
/** Long side, in pixels, of the picture taken for the zoom popup. */
const ZOOM_PIXELS = 1600;

export default function LiveScreen() {
  useKeepAwake();
  const { state, dispatch, camera } = useAppStore();
  const window = useWindowDimensions();
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<'add' | 'move' | 'aim' | null>(null);
  const [asking, setAsking] = useState(false);
  const link = useLink(camera);
  const [zoom, setZoom] = useState<{ uri: string | null; sharp: boolean } | null>(null);

  const { setup, calibration, log, perGroup, aims, click, lastGroupOnly } = state;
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
  // What gets a red marker on the video; groups and holes on the paper are unaffected.
  const shown = highlighted(hits, perGroup, lastGroupOnly);
  // A selected hit can disappear through undo or clear.
  // A selected hit that is no longer highlighted counts as unselected.
  const hit = shown.hits.find((h) => h.id === selected) ?? null;
  const index = hit ? hits.findIndex((h) => h.id === hit.id) : -1;
  const centre = { x: calibration.widthCm * 5, y: calibration.heightCm * 5 };
  // Each group is measured against the aim that was set before it was shot.
  const rows = groupCorrections(
    groupHits(hits, perGroup, setup.distanceM),
    aims,
    perGroup,
    centre,
    setup.distanceM,
    click,
  ).reverse();
  // The aim in force for the next shot, and a later one that starts with the next group.
  const aimNow = aimForShot(aims, hits.length, centre);
  const pending = aims.find((a) => a.fromShot > hits.length);
  const aimGroup = nextAimShot(hits.length, perGroup) / perGroup + 1;

  // Freezes the picture on screen at once, then swaps in a sharper one taken for looking closely.
  const openZoom = () => {
    if (!calibration) return;
    deselect();
    setZoom({ uri: photo.uri, sharp: !camera.capture });
    camera
      .capture?.(warpFor(calibration, ZOOM_PIXELS))
      .then((frame) => setZoom((z) => (z ? { uri: frame.uri, sharp: true } : z)))
      .catch(() => setZoom((z) => (z ? { ...z, sharp: true } : z)));
  };
  const deselect = () => {
    setSelected(null);
    setMode(null);
  };
  const tap = (p: Point) => {
    const at = { x: p.x / view.scale, y: p.y / view.scale };
    if (mode === 'aim') {
      dispatch({ type: 'aimSet', point: at });
      setMode(null);
    } else if (mode === 'add') {
      dispatch({ type: 'hitAdded', point: at });
      setMode(null);
    } else if (mode === 'move' && hit) {
      dispatch({ type: 'hitMoved', id: hit.id, point: at });
      setMode(null);
    } else {
      setSelected(pickHit(shown.hits, at, HIT_RADIUS / view.scale, selected));
    }
  };

  const hint =
    mode === 'aim' ? `Tap where you are aiming. Applies from group ${aimGroup}.`
    : mode === 'add' ? 'Tap the target where the hole is.'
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
            <Text style={[styles.status, link.state === 'reconnecting' && styles.statusLost]}>{!camera.capture ? '● Simulated' : link.state === 'reconnecting' ? '● Video lost' : `● Live video · ${DETECTION_TEXT[detection.status]}`}</Text>
          </View>
          <Pressable accessibilityRole="button" android_ripple={{ color: Colors.borderStrong }} onPress={() => router.push({ pathname: '/sessions', params: photo.uri ? { photo: photo.uri } : {} })} style={styles.link}>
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
            <Button flex={1} label="Aim" onPress={() => { deselect(); setMode('aim'); }} />
            <Button flex={1.3} label="Recalibrate" onPress={() => { deselect(); router.push('/calibrate/position'); }} />
            <Button
              flex={1.6}
              variant="primary"
              label="Sight"
              // The sight view keeps this exact picture, so what you see there is what was on screen here.
              onPress={() => router.push({ pathname: '/sight', params: photo.uri ? { photo: photo.uri } : {} })}
            />
          </View>
        </>
      }
    >
      <TouchSurface width={view.width} height={view.height} label="Corrected target with numbered hits" onTap={tap}>
        <TargetView calibration={calibration} scene={camera.scene} maxSize={maxSize} hits={shown.hits} firstNumber={shown.firstNumber} selectedId={selected} photo={photo.uri}>
          <Crosshair at={aimNow} scale={view.scale} />
          {pending && <Crosshair at={pending.point} scale={view.scale} dashed />}
        </TargetView>
      </TouchSurface>
      {hit && (
        <View pointerEvents="none" style={[styles.inset, hit.x * view.scale < INSET + 40 && hit.y * view.scale < INSET + 40 ? styles.right : styles.left]}>
          <View style={{ transform: [{ translateX: INSET / 2 - hit.x * view.scale * ZOOM }, { translateY: INSET / 2 - hit.y * view.scale * ZOOM }] }}>
            <TargetView calibration={calibration} scene={camera.scene} maxSize={maxSize * ZOOM} hits={shown.hits} firstNumber={shown.firstNumber} selectedId={selected} photo={photo.uri} />
          </View>
        </View>
      )}
      {detection.moved && link.state === 'live' && (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.lost}>
          <Text style={styles.lostTitle}>The camera or target seems to have moved</Text>
          <Text style={styles.small}>
            Detection is paused because the picture is steady but no longer matches. Hits are kept.
          </Text>
          <Button variant="primary" label="Recalibrate" onPress={() => { deselect(); router.push('/calibrate/position'); }} />
          <Button label="Nothing moved, carry on" onPress={detection.relearn} />
        </View>
      )}
      {link.state === 'reconnecting' && (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.lost}>
          <Text style={styles.lostTitle}>Video lost. Reconnecting (try {link.attempt})…</Text>
          <Text style={styles.small}>{link.detail}. Your hits are kept and detection resumes by itself.</Text>
          <Button label="Try now" onPress={() => camera.retryNow?.()} />
        </View>
      )}
      <View style={styles.hintRow}>
        <Text style={styles.hint}>{hint}</Text>
        {!camera.capture && <Button label="Test shot" onPress={camera.fireTestShot} />}
        <Button label="Zoom" accessibilityLabel="Zoom in on the target" onPress={openZoom} />
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: lastGroupOnly }}
        android_ripple={{ color: Colors.borderStrong }}
        onPress={() => {
          deselect();
          dispatch({ type: 'lastGroupOnlySet', value: !lastGroupOnly });
        }}
        style={styles.check}
      >
        <View style={[styles.box, lastGroupOnly && styles.boxChecked]}>
          {lastGroupOnly && <Text style={styles.tick}>✓</Text>}
        </View>
        <Text style={styles.checkText}>Highlight last group only</Text>
      </Pressable>
      {hits.length === 0 && <Text style={styles.empty}>No hits yet. Shoot when the range is clear.</Text>}
      {rows.map(({ group: g, correction }) => {
        const text = correction && describeCorrection(correction, click);
        return (
          <View key={g.number} style={styles.group}>
            <View style={styles.groupTop}>
              <View>
                <Text style={styles.groupName}>Group {g.number}</Text>
                <Text style={styles.small}>{g.hits.length} of {perGroup} shots</Text>
              </View>
              <View style={styles.groupSize}>
                <Text style={styles.moa}>{g.moa === null ? '—' : `${g.moa.toFixed(2)} MOA`}</Text>
                <Text style={styles.small}>{g.sizeMm === null ? 'needs 2 shots' : `${Math.round(g.sizeMm)} mm`}</Text>
              </View>
            </View>
            {text && (
              <View style={styles.correction}>
                <Text style={styles.small}>
                  {g.hits.length < perGroup ? 'So far: ' : ''}{text.miss}
                </Text>
                <Text style={styles.small}>{text.angle}</Text>
                <Text style={styles.adjust}>{text.adjust}</Text>
              </View>
            )}
          </View>
        );
      })}

      <ZoomView
        visible={zoom !== null}
        onClose={() => setZoom(null)}
        calibration={calibration}
        scene={camera.scene}
        photo={zoom?.uri ?? null}
        loading={zoom ? !zoom.sharp : false}
        hits={shown.hits}
        firstNumber={shown.firstNumber}
      />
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

/** The aim point: a ring with a cross, in view pixels. */
function Crosshair({ at, scale, dashed }: { at: { x: number; y: number }; scale: number; dashed?: boolean }) {
  const x = at.x * scale;
  const y = at.y * scale;
  return (
    <>
      <Circle cx={x} cy={y} r={9} fill="none" stroke={Colors.accent} strokeWidth={2} strokeDasharray={dashed ? '4 3' : undefined} />
      <Path d={`M${x - 15} ${y}h30M${x} ${y - 15}v30`} stroke={Colors.accent} strokeWidth={2} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  headerText: { flex: 1 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 18 },
  statusLost: { color: Colors.fail },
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
  lost: {
    gap: 6,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.fail,
    backgroundColor: Colors.failSurface,
  },
  lostTitle: { color: Colors.fail, fontFamily: Fonts.semibold, fontSize: 14 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  box: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  tick: { color: '#000', fontFamily: Fonts.heading, fontSize: 16, lineHeight: 18 },
  checkText: { color: Colors.text, fontFamily: Fonts.body, fontSize: 14 },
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
  groupTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  correction: { marginTop: 6, gap: 2 },
  adjust: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 14 },
  group: {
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
