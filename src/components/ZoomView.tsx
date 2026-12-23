import { memo, useState } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Scene } from '@/camera/scene';
import { Colors, Fonts } from '@/constants/theme';
import type { Calibration } from '@/domain/calibration';
import type { Hit } from '@/domain/hits';
import { clampOffset, clampZoom, MAX_ZOOM, zoomAround } from '@/domain/zoom';

import { Button } from './Button';
import { TargetView, targetViewSize } from './TargetView';

/** The picture is drawn this many times larger than it first shows, so zooming in stays sharp. */
const DETAIL = 2;
const BASE_MARKER = 10;
/** Longest side, in dp, of the target when first shown. */
const MAX_SIDE = 720;

type Props = {
  visible: boolean;
  onClose: () => void;
  calibration: Calibration;
  scene: Scene | null;
  /** The frozen picture of the straightened target; null draws the simulated one. */
  photo: string | null;
  /** True while a sharper picture is still being taken. */
  loading: boolean;
  hits: Hit[];
  firstNumber: number;
};

type Pose = { zoom: number; x: number; y: number };
const HOME: Pose = { zoom: 1, x: 0, y: 0 };

/** A popup with a frozen picture of the target and its numbered hits, to pinch, drag and look closely at. */
export function ZoomView(props: Props) {
  return (
    <Modal visible={props.visible} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      {/* Mounted only while open, so each look starts zoomed out. */}
      {props.visible && <ZoomBody {...props} />}
    </Modal>
  );
}

function ZoomBody({ onClose, calibration, scene, photo, loading, hits, firstNumber }: Props) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [area, setArea] = useState({ width: window.width, height: window.height * 0.6 });
  const [pose, setPose] = useState<Pose>(HOME);
  // The marker keeps about the same size on screen, so a close look at a hole is not hidden by its dot.
  const [committed, setCommitted] = useState(1);

  // Largest picture that fits the window whichever way round the target is.
  const fit = Math.min(
    (area.width - 24) / calibration.widthCm,
    (area.height - 24) / calibration.heightCm,
  ) * Math.max(calibration.widthCm, calibration.heightCm);
  const side = Math.min(fit, MAX_SIDE);
  const base = targetViewSize(calibration, side);
  const detail = targetViewSize(calibration, side * DETAIL);

  /** Changes the pose, keeping the picture covering the window. `focal` is from the window's centre. */
  const move = (change: (p: Pose) => { zoom: number; x: number; y: number }) =>
    setPose((p) => {
      const next = change(p);
      const zoom = clampZoom(next.zoom);
      return {
        zoom,
        x: clampOffset(next.x, base.width, area.width, zoom),
        y: clampOffset(next.y, base.height, area.height, zoom),
      };
    });
  const zoomBy = (factor: number, focalX: number, focalY: number) =>
    move((p) => {
      const zoom = clampZoom(p.zoom * factor);
      return { zoom, x: zoomAround(p.x, focalX, p.zoom, zoom), y: zoomAround(p.y, focalY, p.zoom, zoom) };
    });

  const pan = usePanGesture({
    runOnJS: true,
    onUpdate: (e) => move((p) => ({ ...p, x: p.x + e.changeX, y: p.y + e.changeY })),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => zoomBy(e.scaleChange, e.focalX - area.width / 2, e.focalY - area.height / 2),
    onDeactivate: () => setCommitted(pose.zoom),
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setArea({ width, height });
  };

  return (
    <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Zoom · {pose.zoom.toFixed(1)}×</Text>
          <Text style={styles.hint}>{loading ? 'Getting a sharper picture…' : 'Pinch or drag'}</Text>
        </View>

        <GestureDetector gesture={gesture}>
          <View
            accessible
            accessibilityLabel="Zoomed target. Pinch to zoom, drag to move."
            onLayout={onLayout}
            style={styles.viewport}
          >
            <View
              style={{
                width: detail.width,
                height: detail.height,
                transform: [{ translateX: pose.x }, { translateY: pose.y }, { scale: pose.zoom / DETAIL }],
              }}
            >
              <Content
                calibration={calibration}
                scene={scene}
                photo={photo}
                hits={hits}
                firstNumber={firstNumber}
                size={detail.width > detail.height ? detail.width : detail.height}
                markerRadius={(BASE_MARKER * DETAIL) / committed}
              />
            </View>
          </View>
        </GestureDetector>

        <View style={styles.footer}>
          <View style={styles.row}>
            <Button flex={1} label="−" accessibilityLabel="Zoom out" disabled={pose.zoom <= 1} onPress={() => { zoomBy(1 / 1.5, 0, 0); setCommitted(Math.max(1, pose.zoom / 1.5)); }} />
            <Button flex={1} label="+" accessibilityLabel="Zoom in" disabled={pose.zoom >= MAX_ZOOM} onPress={() => { zoomBy(1.5, 0, 0); setCommitted(Math.min(MAX_ZOOM, pose.zoom * 1.5)); }} />
            <Button flex={1.4} label="Reset" disabled={pose.zoom === 1 && pose.x === 0 && pose.y === 0} onPress={() => { setPose(HOME); setCommitted(1); }} />
          </View>
          <Button variant="primary" label="Back to live view" onPress={onClose} />
        </View>
    </GestureHandlerRootView>
  );
}

type ContentProps = {
  calibration: Calibration;
  scene: Scene | null;
  photo: string | null;
  hits: Hit[];
  firstNumber: number;
  size: number;
  markerRadius: number;
};

/** Drawn once per picture and marker size, so dragging only moves it. */
const Content = memo(function Content({ calibration, scene, photo, hits, firstNumber, size, markerRadius }: ContentProps) {
  return (
    <TargetView
      calibration={calibration}
      scene={scene}
      maxSize={size}
      hits={hits}
      firstNumber={firstNumber}
      photo={photo}
      markerRadius={markerRadius}
    />
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background, gap: 8 },
  header: { paddingHorizontal: 16, paddingTop: 8, gap: 2 },
  title: { color: Colors.text, fontFamily: Fonts.heading, fontSize: 20 },
  hint: { color: Colors.muted, fontFamily: Fonts.body, fontSize: 13 },
  viewport: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  footer: { paddingHorizontal: 16, gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
});
