import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Crosshair } from '@/components/Crosshair';
import { GroupList } from '@/components/live/GroupList';
import { LiveBanner } from '@/components/live/LiveBanner';
import { LiveControls, type TapMode } from '@/components/live/LiveControls';
import { LiveHeader } from '@/components/live/LiveHeader';
import { Screen } from '@/components/Screen';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { TouchSurface } from '@/components/TouchSurface';
import { ZoomView } from '@/components/ZoomView';
import { Colors, Fonts } from '@/constants/theme';
import { caliberName } from '@/domain/calibers';
import { targetCentre, warpFor } from '@/domain/calibration';
import type { Point } from '@/domain/geometry';
import { groupHits, highlighted } from '@/domain/grouping';
import { pickHit } from '@/domain/hits';
import { aimForShot, groupCorrections, nextAimShot } from '@/domain/sight';
import { useCapture } from '@/hooks/useCapture';
import { cameraNative } from '@/native/cameraNative';
import { useAppStore } from '@/store/AppStore';
import { useWatchSession } from '@/store/WatchProvider';

const HIT_RADIUS = 22;
const ZOOM = 2.5;
const INSET = 110;
/** Long side, in pixels, of the picture taken for the zoom popup. */
const ZOOM_PIXELS = 1600;
/** Wait between pictures on the live view. */
const REFRESH_MS = 600;

/** Back leaves the app but keeps the session: Android would otherwise close an app opened from a link. */
const leaveOnBack = () => {
  const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
    cameraNative?.moveToBackground().catch(() => {});
    return cameraNative !== null;
  });
  return () => subscription.remove();
};

export default function LiveScreen() {
  useKeepAwake();
  useFocusEffect(useCallback(leaveOnBack, []));
  const { state, dispatch, camera } = useAppStore();
  const { link, detection, relearn } = useWatchSession();
  const window = useWindowDimensions();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mode, setMode] = useState<TapMode>(null);
  const [asking, setAsking] = useState(false);
  const [zoom, setZoom] = useState<{ uri: string | null; sharp: boolean } | null>(null);

  const { setup, calibration, log, perGroup, aims, click, lastGroupOnly } = state;
  // A real camera: the target cut out of the picture and straightened.
  const photo = useCapture(camera, calibration ? warpFor(calibration) : undefined, REFRESH_MS);
  if (!setup || !calibration) return <Redirect href="/" />;

  const maxSize = Math.min(window.width - 32, 480, window.height * 0.45);
  const view = targetViewSize(calibration, maxSize);
  const hits = log.hits;
  // What gets a red marker on the video; groups and holes on the paper are unaffected.
  const shown = highlighted(hits, perGroup, lastGroupOnly);
  // A selected hit can disappear through undo or clear, or by no longer being highlighted.
  const hit = shown.hits.find((h) => h.id === selectedId) ?? null;
  const selected = hit && { hit, index: hits.findIndex((h) => h.id === hit.id) };

  const centre = targetCentre(calibration);
  // Each group is measured against the aim that was set before it was shot.
  const groups = groupHits(hits, perGroup, setup.distanceM);
  const rows = groupCorrections(groups, aims, perGroup, centre, setup.distanceM, click);
  // The aim in force for the next shot, and a later one that starts with the next group.
  const aimNow = aimForShot(aims, hits.length, centre);
  const aimNext = aims.find((a) => a.fromShot > hits.length);

  const deselect = () => {
    setSelectedId(null);
    setMode(null);
  };
  const recalibrate = () => {
    deselect();
    router.push('/calibrate/position');
  };
  // Other screens keep the exact picture that was on screen here.
  const photoParams = photo.uri ? { photo: photo.uri } : {};

  // Freezes the picture on screen at once, then swaps in a sharper one taken for looking closely.
  const openZoom = () => {
    deselect();
    setZoom({ uri: photo.uri, sharp: !camera.capture });
    camera
      .capture?.(warpFor(calibration, ZOOM_PIXELS))
      .then((frame) => setZoom((z) => z && { uri: frame.uri, sharp: true }))
      .catch(() => setZoom((z) => z && { ...z, sharp: true }));
  };

  const tap = (p: Point) => {
    const at = { x: p.x / view.scale, y: p.y / view.scale };
    if (mode === null || (mode === 'move' && !hit)) {
      setSelectedId(pickHit(shown.hits, at, HIT_RADIUS / view.scale, selectedId));
      return;
    }
    if (mode === 'aim') dispatch({ type: 'aimSet', point: at });
    else if (mode === 'add') dispatch({ type: 'hitAdded', point: at });
    else if (hit) dispatch({ type: 'hitMoved', id: hit.id, point: at });
    setMode(null);
  };

  const hint = () => {
    if (mode === 'aim') return `Tap where you are aiming. Applies from group ${nextAimShot(hits.length, perGroup) / perGroup + 1}.`;
    if (mode === 'add') return 'Tap the target where the hole is.';
    if (mode === 'move') return 'Tap the new position.';
    if (selected) return `Shot ${selected.index + 1} selected.`;
    return hits.length ? 'Tap a hit to edit it. White ring: newest.' : 'Reference photo taken.';
  };

  const target = { calibration, scene: camera.scene, hits: shown.hits, firstNumber: shown.firstNumber };

  return (
    <Screen
      header={
        <LiveHeader
          title={`${setup.distanceM} m · ${caliberName(setup.caliberId, setup.customMm)}`}
          simulated={!camera.capture}
          link={link}
          detection={detection}
          onSessions={() => router.push({ pathname: '/sessions', params: photoParams })}
        />
      }
      footer={
        <LiveControls
          dispatch={dispatch}
          perGroup={perGroup}
          hits={hits}
          selected={selected}
          canUndo={log.past.length > 0}
          setMode={setMode}
          deselect={deselect}
          onClear={() => setAsking(true)}
          onRecalibrate={recalibrate}
          onSight={() => router.push({ pathname: '/sight', params: photoParams })}
        />
      }
    >
      <TouchSurface width={view.width} height={view.height} label="Corrected target with numbered hits" onTap={tap}>
        <TargetView {...target} maxSize={maxSize} selectedId={selectedId} photo={photo.uri}>
          <Crosshair at={aimNow} scale={view.scale} />
          {aimNext && <Crosshair at={aimNext.point} scale={view.scale} dashed />}
        </TargetView>
      </TouchSurface>
      {hit && (
        <View pointerEvents="none" style={[styles.inset, hit.x * view.scale < INSET + 40 && hit.y * view.scale < INSET + 40 ? styles.right : styles.left]}>
          <View style={{ transform: [{ translateX: INSET / 2 - hit.x * view.scale * ZOOM }, { translateY: INSET / 2 - hit.y * view.scale * ZOOM }] }}>
            <TargetView {...target} maxSize={maxSize * ZOOM} selectedId={selectedId} photo={photo.uri} />
          </View>
        </View>
      )}
      <LiveBanner
        link={link}
        moved={detection.moved}
        problem={detection.error ?? photo.error}
        onRetry={() => camera.retryNow?.()}
        onResume={() => camera.resume?.()}
        onRecalibrate={recalibrate}
        onRelearn={relearn}
      />
      <View style={styles.hintRow}>
        <Text style={styles.hint}>{hint()}</Text>
        {camera.fireTestShot && <Button label="Test shot" onPress={camera.fireTestShot} />}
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
      <GroupList rows={rows} perGroup={perGroup} click={click} />

      <ZoomView
        {...target}
        visible={zoom !== null}
        onClose={() => setZoom(null)}
        photo={zoom?.uri ?? null}
        loading={zoom !== null && !zoom.sharp}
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

const styles = StyleSheet.create({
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
  sheetMuted: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 14 },
  sheetText: { color: Colors.text, fontFamily: Fonts.body, fontSize: 14 },
});
