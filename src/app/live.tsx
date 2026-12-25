import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/Button';
import { Crosshair } from '@/components/Crosshair';
import { GroupList } from '@/components/live/GroupList';
import { HitBar, type TapMode } from '@/components/live/HitBar';
import { HitPulse, useHitPulse } from '@/components/live/HitPulse';
import { LiveBanner } from '@/components/live/LiveBanner';
import { LiveHeader } from '@/components/live/LiveHeader';
import { LiveMenu, MENU_BUTTON, MenuButton } from '@/components/live/LiveMenu';
import { LivePopups } from '@/components/live/LivePopups';
import { QuickButtons, useQuickButtons } from '@/components/live/QuickButtons';
import { Screen } from '@/components/Screen';
import { TargetView, targetViewSize } from '@/components/TargetView';
import { Zoomable, type ZoomHandle } from '@/components/Zoomable';
import { Colors, Fonts } from '@/constants/theme';
import { caliberName } from '@/domain/calibers';
import { targetCentre, warpFor } from '@/domain/calibration';
import type { Point } from '@/domain/geometry';
import { groupHits, highlighted } from '@/domain/grouping';
import { pickHit } from '@/domain/hits';
import { anyOpen, closeTop, NO_LAYERS } from '@/domain/liveLayers';
import { LIVE_MARGIN, longestSide, targetWindow } from '@/domain/liveLayout';
import { aimForShot, groupCorrections } from '@/domain/sight';
import { DOUBLE_TAP_MS } from '@/domain/viewport';
import { useCapture } from '@/hooks/useCapture';
import { cameraNative } from '@/native/cameraNative';
import { keepImage } from '@/persistence/sessionImage';
import { useAppStore } from '@/store/AppStore';
import { currentSession } from '@/store/reducer';
import { useWatchSession } from '@/store/WatchProvider';

const HIT_RADIUS = 22;
/** Long side, in pixels, of the pictures taken while zoomed in. */
const ZOOM_PIXELS = 1600;
/** Wait between pictures on the live view. */
const REFRESH_MS = 600;
/** Time for the whole target to be drawn again before a picture of it is made. */
const REDRAW_MS = 150;
/** Space under the menu button and the hit bar. */
const BOTTOM = 18;
/** Space between the menu button and what is above or beside it. */
const BUTTON_GAP = 10;

export default function LiveScreen() {
  useKeepAwake();
  const { state, dispatch, camera } = useAppStore();
  const { link, detection, hasAudio, relearn } = useWatchSession();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const zoomable = useRef<ZoomHandle>(null);
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mode, setMode] = useState<TapMode>(null);
  const [layers, setLayers] = useState(NO_LAYERS);
  const [resetting, setResetting] = useState(false);
  /** A tap that adds or moves a hit, held back until it cannot be the start of a double tap. */
  const heldTap = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { setup, calibration, log, perGroup, aims, click, lastGroupOnly, detectedId, hitEffect } = state;
  const hits = log.hits;
  // What gets a red marker on the video; groups and holes on the paper are unaffected.
  const shown = highlighted(hits, perGroup, lastGroupOnly);
  // A selected hit can disappear through undo or clear, or by no longer being highlighted.
  const hit = shown.hits.find((h) => h.id === selectedId) ?? null;
  const index = hits.findIndex((h) => h.id === hit?.id);
  const awaited = mode === 'move' && !hit ? null : mode;

  const pulse = useHitPulse(detectedId, hitEffect);
  const quick = useQuickButtons(anyOpen(layers) || awaited !== null);
  // A real camera: the target cut out of the picture and straightened, sharper for a close look.
  const warp = calibration ? warpFor(calibration, zoom > 1 ? ZOOM_PIXELS : undefined) : undefined;
  const photo = useCapture(camera, warp, REFRESH_MS);

  // Back leaves the app but keeps the session: Android would otherwise close an app opened from a link.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        const next = closeTop(layers);
        if (next) {
          setLayers(next);
          return true;
        }
        cameraNative?.moveToBackground().catch(() => {});
        return cameraNative !== null;
      });
      return () => subscription.remove();
    }, [layers]),
  );

  const dropHeldTap = () => {
    if (heldTap.current) clearTimeout(heldTap.current);
    heldTap.current = null;
  };
  useEffect(() => dropHeldTap, []);

  // A reset goes to the start screen by itself.
  if (!setup || !calibration) return resetting ? null : <Redirect href="/" />;

  const view = targetWindow(screen, insets);
  const maxSize = longestSide({ width: calibration.widthCm, height: calibration.heightCm }, view);
  const content = targetViewSize(calibration, maxSize);
  const inView = (p: Point): Point => ({ x: p.x * content.scale, y: p.y * content.scale });
  // Looked up among all hits, so that switching to the last group only does not make it arrive again.
  const detected = hits.find((h) => h.id === detectedId);
  const pulsing = shown.hits.find((h) => h.id === pulse.id);

  const centre = targetCentre(calibration);
  // Each group is measured against the aim that was set before it was shot.
  const groups = groupHits(hits, perGroup, setup.distanceM);
  const rows = groupCorrections(groups, aims, perGroup, centre, setup.distanceM, click);
  // The aim in force for the next shot, and a later one that starts with the next group.
  const aimNow = aimForShot(aims, hits.length, centre);
  const aimNext = aims.find((a) => a.fromShot > hits.length);

  /** Drops the selection and any tap that is awaited or held back. */
  const deselect = () => {
    dropHeldTap();
    setSelectedId(null);
    setMode(null);
  };
  /** Leaves nothing open or awaited, for going elsewhere. */
  const settle = () => {
    deselect();
    setLayers(NO_LAYERS);
  };
  const recalibrate = () => {
    settle();
    zoomable.current?.reset();
    router.push('/calibrate/position');
  };
  // Other screens keep the exact picture that was on screen here.
  const photoParams = photo.uri ? { photo: photo.uri } : {};
  const openSight = () => {
    settle();
    router.push({ pathname: '/sight', params: photoParams });
  };
  const openSessions = () => {
    settle();
    router.push({ pathname: '/sessions', params: photoParams });
  };

  const tap = (p: Point) => {
    const at = { x: p.x / content.scale, y: p.y / content.scale };
    if (awaited === null) {
      quick.show();
      setMode(null);
      setSelectedId(pickHit(shown.hits, at, HIT_RADIUS / zoom / content.scale, selectedId));
      return;
    }
    dropHeldTap();
    heldTap.current = setTimeout(() => {
      heldTap.current = null;
      if (awaited === 'add') dispatch({ type: 'hitAdded', point: at });
      else if (hit) dispatch({ type: 'hitMoved', id: hit.id, point: at });
      setMode(null);
      quick.show();
    }, DOUBLE_TAP_MS);
  };
  const tapBeside = () => {
    if (awaited !== null) return;
    quick.show();
    deselect();
  };

  const clear = () => {
    dispatch({ type: 'cleared' });
    settle();
    zoomable.current?.reset();
  };

  /** A picture of the whole target for the session that a reset saves, or null if it cannot be made. */
  const targetPicture = async (id: string): Promise<string | null> => {
    try {
      zoomable.current?.reset();
      await new Promise((resolve) => setTimeout(resolve, REDRAW_MS));
      const target = zoomable.current?.content;
      return target ? keepImage(await captureRef(target, { format: 'png', quality: 1 }), id) : null;
    } catch {
      return null;
    }
  };
  const reset = async () => {
    setResetting(true);
    deselect();
    const now = new Date();
    const id = `session-${now.getTime()}`;
    const imageUri = currentSession(state) ? await targetPicture(id) : null;
    dispatch({ type: 'setupReset', id, now: now.toISOString(), imageUri });
    camera.forget();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  const hint = () => {
    if (awaited === 'add') return 'Tap the target where the hole is. You can still zoom and drag.';
    if (awaited === 'move') return 'Tap the new position.';
    if (hit) return `Shot ${index + 1} selected.`;
    if (zoom > 1) return 'Drag to move. Double tap to see it all.';
    return 'Tap for Add hit and Undo. Pinch or double tap to zoom.';
  };

  const menuOpen = layers.menu !== null;
  const bottom = insets.bottom + BOTTOM;
  const aboveButton = bottom + MENU_BUTTON + BUTTON_GAP;

  return (
    <View style={styles.root}>
      <View importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={styles.root}>
        <Screen
          header={
            <LiveHeader
              title={`${setup.distanceM} m · ${caliberName(setup.caliberId, setup.customMm)}`}
              simulated={!camera.capture}
              link={link}
              detection={detection}
              onSessions={openSessions}
            />
          }
          fixed={
            <>
              <View>
                <Zoomable
                  ref={zoomable}
                  view={view}
                  content={content}
                  label="Target with numbered hits. Pinch or double tap to zoom, drag to move."
                  onTap={tap}
                  onTapBeside={tapBeside}
                  onDoubleTap={dropHeldTap}
                  onInteracting={quick.touch}
                  onZoom={setZoom}
                  watch={detected ? { id: detected.id, ...inView(detected) } : null}
                >
                  {(z) => (
                    <>
                      <TargetView
                        calibration={calibration}
                        scene={camera.scene}
                        hits={shown.hits}
                        firstNumber={shown.firstNumber}
                        maxSize={maxSize}
                        selectedId={selectedId}
                        photo={photo.uri}
                        markScale={1 / z}
                      >
                        <Crosshair at={aimNow} scale={content.scale} markScale={1 / z} />
                        {aimNext && <Crosshair at={aimNext.point} scale={content.scale} markScale={1 / z} dashed />}
                      </TargetView>
                      {pulsing && !resetting && <HitPulse key={pulsing.id} at={inView(pulsing)} markScale={1 / z} onEnd={pulse.end} />}
                    </>
                  )}
                </Zoomable>
                {quick.visible && (
                  <QuickButtons
                    canUndo={log.past.length > 0}
                    pressable={quick.pressable}
                    onTouch={quick.show}
                    onAdd={() => {
                      deselect();
                      setMode('add');
                    }}
                    onUndo={() => {
                      dispatch({ type: 'undone' });
                      deselect();
                    }}
                  />
                )}
              </View>
              <View style={styles.hintRow}>
                <Text accessibilityLiveRegion="polite" style={styles.hint}>{hint()}</Text>
                {camera.fireTestShot && <Button label="Test shot" onPress={camera.fireTestShot} />}
              </View>
            </>
          }
        >
          <LiveBanner
            link={link}
            moved={detection.moved}
            problem={detection.error ?? photo.error}
            onRetry={() => camera.retryNow?.()}
            onResume={() => camera.resume?.()}
            onRecalibrate={recalibrate}
            onRelearn={relearn}
          />
          <GroupList rows={rows} perGroup={perGroup} click={click} />
          {/* Lets the last card scroll clear of the menu button. */}
          <View style={styles.clearance} />
        </Screen>
      </View>

      {hit && !menuOpen && (
        <View style={[styles.hitBar, { bottom }]}>
          <HitBar
            id={hit.id}
            index={index}
            count={hits.length}
            dispatch={dispatch}
            onMove={() => setMode('move')}
            onDelete={() => {
              dispatch({ type: 'hitDeleted', id: hit.id });
              deselect();
            }}
          />
        </View>
      )}
      {layers.menu && (
        <>
          {/* The menu button does the same for a screen reader. */}
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={() => setLayers(NO_LAYERS)}
            style={StyleSheet.absoluteFill}
          />
          {/* Out of the way while a popup is open, and back when it closes. */}
          {!layers.popup && (
            <View style={[styles.menu, { bottom: aboveButton }]}>
              <LiveMenu
                menu={layers.menu}
                setMenu={(menu) => setLayers({ menu, popup: null })}
                openPopup={(popup) => setLayers({ ...layers, popup })}
                dispatch={dispatch}
                perGroup={perGroup}
                lastGroupOnly={lastGroupOnly}
                streamAudio={state.streamAudio}
                hasAudio={hasAudio}
                hitEffect={hitEffect}
                onSight={openSight}
                onRecalibrate={recalibrate}
                maxHeight={screen.height - insets.top - aboveButton - BUTTON_GAP}
              />
            </View>
          )}
        </>
      )}
      <View style={[styles.menu, { bottom }]}>
        <MenuButton
          open={menuOpen}
          onPress={() => {
            deselect();
            setLayers(menuOpen ? NO_LAYERS : { menu: 'main', popup: null });
          }}
        />
      </View>

      <LivePopups
        popup={layers.popup}
        onClose={() => {
          if (!resetting) setLayers(closeTop(layers) ?? NO_LAYERS);
        }}
        dispatch={dispatch}
        perGroup={perGroup}
        hitEffect={hitEffect}
        hits={hits.length}
        onClear={clear}
        onReset={reset}
        resetting={resetting}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hint: { flex: 1, color: Colors.muted, fontFamily: Fonts.body, fontSize: 12 },
  clearance: { height: MENU_BUTTON + BOTTOM },
  hitBar: { position: 'absolute', left: 8, right: LIVE_MARGIN + MENU_BUTTON + 8 },
  menu: { position: 'absolute', right: LIVE_MARGIN },
});
