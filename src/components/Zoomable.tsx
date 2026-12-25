import { memo, useCallback, useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type ComponentRef, type ReactNode, type Ref, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';

import { Colors, Fonts } from '@/constants/theme';
import type { Point, Size } from '@/domain/geometry';
import {
  clampPose,
  contentPoint,
  follow,
  HOME,
  isDoubleTap,
  isOnPicture,
  isZoomed,
  panBy,
  pinchBy,
  settle,
  toggleZoom,
  type Pose,
  type Tap,
  type Watched,
} from '@/domain/viewport';

import { Detail } from './DetailSvg';

/** The picture is drawn this many times larger than it first shows, so zooming in stays sharp. */
const DETAIL = 2;
/** A touch that moves further than this, in dp, is not a tap. */
const TAP_SLOP = 8;
/** Long, so that a slow, careful press still counts as a tap. */
const TAP_MS = 10_000;
/** Time for the whole picture to be drawn again after reset(), before it is captured. */
export const REDRAW_MS = 150;

export type ZoomHandle = {
  /** Shows the whole picture again. */
  reset(): void;
  /**
   * The picture without the chips, for capturing. Call reset() and let it redraw first: marks are
   * drawn for the current zoom, so a capture taken while zoomed in shows them tiny.
   */
  content: RefObject<ComponentRef<typeof View> | null>;
};

type Props = {
  /** The window the picture is looked at through. */
  view: Size;
  /** The picture's size at zoom 1. It is centred, and should fit in `view`. */
  content: Size;
  label: string;
  /**
   * A tap on the picture, in content coordinates. Called at once, so also for the first tap of a
   * double tap; `onDoubleTap` follows within DOUBLE_TAP_MS if it turns out to be one.
   */
  onTap?: (p: Point) => void;
  /** The same for a tap in the empty area beside the picture. */
  onTapBeside?: () => void;
  onDoubleTap?: () => void;
  /** A finger touches the window, or the last one leaves it. */
  onTouch?: () => void;
  /** True from the first finger down until the last one is up. Turn page scrolling off meanwhile. */
  onInteracting?: (on: boolean) => void;
  /** The zoom at rest: once when mounted, then each time it changes. Not every step of a pinch. */
  onZoom?: (zoom: number) => void;
  /** A point to call attention to if it arrives outside the visible part. */
  watch?: Watched | null;
  /** Draws the picture at `content` size. Gets the zoom at rest, not every step of a pinch. */
  children: (zoom: number) => ReactNode;
  ref?: Ref<ZoomHandle>;
};

/** A picture to pinch, drag and double tap. Zoom and position hold while its children change. */
export function Zoomable({ view, content, label, onTap, onTapBeside, onDoubleTap, onTouch, onInteracting, onZoom, watch = null, children, ref }: Props) {
  const { t } = useTranslation();
  const [moved, setMoved] = useState<Pose>(HOME);
  const [pinching, setPinching] = useState(false);
  const [restZoom, setRestZoom] = useState(1);
  const [watched, setWatched] = useState({ last: watch?.id ?? null, missed: false });
  const picture = useRef<ComponentRef<typeof View>>(null);
  const lastTap = useRef<Tap | null>(null);
  /** Whether the current touch has had a second finger, which makes it something other than a tap. */
  const twoFingers = useRef(false);

  // The window or the picture may have changed size since the last move.
  const pose = clampPose(moved, content, view);

  if (!pinching && restZoom !== pose.zoom) setRestZoom(pose.zoom);
  const reportZoom = useEffectEvent((zoom: number) => onZoom?.(zoom));
  useEffect(() => reportZoom(restZoom), [restZoom]);

  const followed = follow(watched, watch, pose, content, view);
  if (followed !== watched) setWatched(followed);

  const move = (change: (p: Pose) => Pose) => setMoved((p) => change(clampPose(p, content, view)));
  const showAll = useCallback(() => {
    lastTap.current = null;
    setMoved(HOME);
  }, []);
  useImperativeHandle(ref, () => ({ reset: showAll, content: picture }), [showAll]);

  // Pan begins with the first finger and finalizes with the last, whether or not it became a drag.
  const pan = usePanGesture({
    runOnJS: true,
    // Follow the middle of the fingers. Android otherwise follows one, and the picture slides in a pinch.
    averageTouches: true,
    onBegin: () => {
      twoFingers.current = false;
      onInteracting?.(true);
      onTouch?.();
    },
    onUpdate: (e) => move((p) => panBy(p, e.changeX, e.changeY, content, view)),
    onFinalize: () => {
      onInteracting?.(false);
      onTouch?.();
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    // Begins when the second finger comes down.
    onBegin: () => {
      twoFingers.current = true;
    },
    onUpdate: (e) => move((p) => pinchBy(p, e.scaleChange, { x: e.focalX, y: e.focalY }, content, view)),
    onActivate: () => setPinching(true),
    onDeactivate: () => {
      setPinching(false);
      move(settle);
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: TAP_SLOP,
    maxDuration: TAP_MS,
    onActivate: (e) => {
      if (twoFingers.current) return;
      const at = { x: e.x, y: e.y };
      // eslint-disable-next-line react-hooks/purity -- runs on a touch, not while rendering
      const latest = { at, time: Date.now() };
      if (isDoubleTap(lastTap.current, latest)) {
        lastTap.current = null;
        move((p) => toggleZoom(p, at, content, view));
        onDoubleTap?.();
        return;
      }
      lastTap.current = latest;
      const p = contentPoint(pose, at, content, view);
      if (isOnPicture(p, content)) onTap?.(p);
      else onTapBeside?.();
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);

  return (
    <View style={[styles.window, view]}>
      <GestureDetector gesture={gesture}>
        <View accessible accessibilityLabel={label} style={[styles.surface, view]}>
          <View
            ref={picture}
            collapsable={false}
            pointerEvents="none"
            style={[content, { transform: [{ translateX: pose.x }, { translateY: pose.y }, { scale: pose.zoom }] }]}
          >
            <Detail value={DETAIL}>
              <Picture zoom={restZoom} draw={children} />
            </Detail>
          </View>
        </View>
      </GestureDetector>
      {/* Beside the gesture surface, not inside it, so that pressing a chip is not a tap on the picture. */}
      {isZoomed(pose) && (
        <View style={[styles.chip, styles.zoomChip]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('zoom.zoomed', { zoom: pose.zoom.toFixed(1) })}
            android_ripple={{ color: Colors.borderStrong }}
            onPress={showAll}
            style={[styles.press, styles.zoomPress]}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
                d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
                fill="none"
                stroke={Colors.text}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={styles.zoomText}>{t('zoom.chip', { zoom: pose.zoom.toFixed(1) })}</Text>
          </Pressable>
        </View>
      )}
      {followed.missed && (
        <View pointerEvents="box-none" style={styles.newRow}>
          <View accessibilityLiveRegion="polite" style={styles.chip}>
            <Pressable
              accessibilityRole="button"
              android_ripple={{ color: Colors.accentDim }}
              onPress={showAll}
              style={[styles.press, styles.newPress]}
            >
              <Text style={styles.newText}>{t('zoom.newHit')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/** Redrawn when what it shows or the zoom at rest changes, so dragging only moves it. */
const Picture = memo(function Picture({ zoom, draw }: { zoom: number; draw: (zoom: number) => ReactNode }) {
  return draw(zoom);
});

const styles = StyleSheet.create({
  window: { alignSelf: 'center', borderRadius: 12, overflow: 'hidden', backgroundColor: Colors.surface },
  surface: { alignItems: 'center', justifyContent: 'center' },
  // Clips the ripple to the rounded corners.
  chip: { borderRadius: 14, overflow: 'hidden' },
  zoomChip: { position: 'absolute', left: 8, top: 8 },
  press: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14 },
  zoomPress: {
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: 'rgba(15,19,17,0.9)',
  },
  zoomText: { color: Colors.text, fontFamily: Fonts.semibold, fontSize: 13 },
  newRow: { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center' },
  newPress: { paddingHorizontal: 16, backgroundColor: Colors.accent },
  newText: { color: Colors.onAccent, fontFamily: Fonts.semibold, fontSize: 13 },
});
