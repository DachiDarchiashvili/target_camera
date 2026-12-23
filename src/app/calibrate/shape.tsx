import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Circle, G, Path, Polygon } from 'react-native-svg';

import { ringPoints } from '@/camera/scene';
import { fromDesign } from '@/camera/simulated';
import { Button } from '@/components/Button';
import { FrameView, svgPoints } from '@/components/FrameView';
import { ProgressHeader } from '@/components/ProgressHeader';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TouchSurface } from '@/components/TouchSurface';
import { Colors } from '@/constants/theme';
import { defaultHandles, fitsFrame, isSilhouette, moveHandle, targetPoints, type Shape } from '@/domain/calibration';
import { applyHomography, distance, homographyFrom, type Point, type Quad } from '@/domain/geometry';
import { silhouetteOutline } from '@/domain/silhouette';
import { useCapture } from '@/hooks/useCapture';
import { useAppStore } from '@/store/AppStore';

const SHAPES: { value: Shape; label: string }[] = [
  { value: 'square', label: 'Square' },
  { value: 'rectangle', label: 'Rectangle' },
  { value: 'circle', label: 'Circle' },
];
const PERSON_SHAPES: { value: Shape; label: string }[] = [
  { value: 'silhouetteSquare', label: 'Person, square' },
  { value: 'silhouetteRound', label: 'Person, rounded' },
];
const CORNERS = fromDesign([[82, 66], [276, 44], [294, 272], [78, 226]]);
const EDGES = fromDesign([[172, 58], [270, 143], [184, 252], [84, 156]]);
const defaults = (shape: Shape) => (shape === 'circle' ? EDGES : CORNERS);

const GRAB_RADIUS = 34;
const LOUPE = 110;

/** The outline through the handles: a quadrilateral, a circle seen in perspective, or a person inside the box. */
function outline(shape: Shape, handles: Quad): Point[] {
  if (isSilhouette(shape)) {
    // The figure is drawn inside the box the four handles make.
    const toFrame = homographyFrom(targetPoints(shape, 1, 1), handles)!;
    return silhouetteOutline(shape).map((p) => applyHomography(toFrame, p));
  }
  if (shape !== 'circle') return handles;
  const toFrame = homographyFrom(targetPoints('circle', 1, 1), handles)!;
  return ringPoints({ x: 0.5, y: 0.5 }, 0.5).map((p) => applyHomography(toFrame, p));
}

export default function ShapeScreen() {
  const { state, camera } = useAppStore();
  const window = useWindowDimensions();
  const [shape, setShape] = useState<Shape>(state.calibration?.shape ?? 'square');
  const real = camera.capture !== undefined;
  // A real frame has its own size, so the first handles are laid out on it; the simulated ones use the design's.
  const startHandles = (next: Shape) => (real ? defaultHandles(next, camera.frame) : defaults(next));
  const [handles, setHandles] = useState<Quad>(() => {
    // Handles placed on a picture of another size would be in the wrong place.
    const kept = state.calibration;
    return kept && fitsFrame(kept, camera.frame) ? kept.handles : startHandles(shape);
  });
  const [drag, setDrag] = useState<number | null>(null);
  const photo = useCapture(camera);

  if (!state.setup) return <Redirect href="/" />;

  const { frame, scene } = camera;
  // Leaves room for the controls on short screens.
  const width = Math.min(window.width - 40, 480, window.height * 0.48 * (frame.width / frame.height));
  const height = width * (frame.height / frame.width);
  const scale = width / frame.width;
  const toFrame = (p: Point) => ({ x: p.x / scale, y: p.y / scale });

  const pickShape = (next: Shape) => {
    setShape(next);
    // Square and rectangle share corner handles, so switching between them keeps the work.
    // Circles use edge handles and people a tall box, so those start over; the rest keep their handles.
    if ((next === 'circle') !== (shape === 'circle') || isSilhouette(next) !== isSilhouette(shape)) {
      setHandles(startHandles(next));
    }
  };
  const grab = (p: Point) => {
    const touch = toFrame(p);
    const gaps = handles.map((h) => distance(h, touch));
    const nearest = gaps.indexOf(Math.min(...gaps));
    if (gaps[nearest] * scale <= GRAB_RADIUS) setDrag(nearest);
  };
  const dragTo = (p: Point) => {
    if (drag !== null) setHandles((current) => moveHandle(current, drag, toFrame(p), frame));
  };

  const held = drag === null ? null : handles[drag];
  const overlay = (
    <G>
      {isSilhouette(shape) && (
        // The box the handles make, since the figure only touches it in a few places.
        <Polygon
          points={svgPoints(handles)}
          fill="none"
          stroke={Colors.accent}
          strokeOpacity={0.55}
          strokeWidth={1.5 / scale}
          strokeDasharray={`${8 / scale} ${6 / scale}`}
        />
      )}
      <Polygon
        points={svgPoints(outline(shape, handles))}
        fill={Colors.accent}
        fillOpacity={0.12}
        stroke={Colors.accent}
        strokeWidth={2 / scale}
      />
      {handles.map((h, i) => (
        <G key={i}>
          <Circle cx={h.x} cy={h.y} r={16 / scale} fill={Colors.accent} fillOpacity={0.25} stroke={Colors.accent} strokeWidth={2 / scale} />
          <Circle cx={h.x} cy={h.y} r={2.5 / scale} fill={Colors.accent} />
        </G>
      ))}
    </G>
  );

  const loupeSide = LOUPE / scale / 2.5;

  return (
    <Screen
      header={<ProgressHeader step={2} />}
      // A native ScrollView would otherwise take over a vertical handle drag.
      scrollEnabled={drag === null}
      title="Match the target"
      subtitle={`${real ? 'Live camera.' : 'Simulated camera.'} ${shape === 'circle'
        ? 'Drag the handles onto the top, right, bottom and left edges.'
        : isSilhouette(shape)
          ? 'Drag the corners of the box until the figure sits on the target: top of the head, the shoulders, the bottom edge.'
          : 'Pick a shape, then drag each handle onto a corner.'}`}
      footer={
        <View style={styles.row}>
          <Button flex={1} label="Retake frame" onPress={() => { photo.retake(); setHandles(startHandles(shape)); }} />
          <Button
            flex={2}
            variant="primary"
            label="Next: size"
            onPress={() => router.push({
              pathname: '/calibrate/size',
              params: { shape, handles: JSON.stringify(handles) },
            })}
          />
        </View>
      }
    >
      <Segmented options={SHAPES} value={shape} onChange={pickShape} />
      <Segmented options={PERSON_SHAPES} value={shape} onChange={pickShape} />
      {photo.error && <Text style={styles.error}>{photo.error}</Text>}
      <View style={{ width, alignSelf: 'center' }}>
        <TouchSurface
          width={width}
          height={height}
          label="Captured frame with adjustable target outline"
          onStart={grab}
          onMove={dragTo}
          onEnd={() => setDrag(null)}
        >
          <FrameView scene={scene} frame={frame} width={width} height={height} photo={photo.uri}>{overlay}</FrameView>
        </TouchSurface>
        {held && (
          // Moves to the other side when the finger is near the top left.
          <View pointerEvents="none" style={[styles.loupe, held.x * scale < LOUPE + 40 && held.y * scale < LOUPE + 40 ? styles.right : styles.left]}>
            <FrameView
              scene={scene}
              frame={frame}
              width={LOUPE}
              height={LOUPE}
              photo={photo.uri}
              viewBox={`${held.x - loupeSide / 2} ${held.y - loupeSide / 2} ${loupeSide} ${loupeSide}`}
            >
              <Path
                d={`M${held.x - loupeSide / 6} ${held.y}h${loupeSide / 3}M${held.x} ${held.y - loupeSide / 6}v${loupeSide / 3}`}
                stroke={Colors.accent}
                strokeWidth={loupeSide / LOUPE}
              />
            </FrameView>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  error: { color: Colors.accent, fontSize: 14 },
  row: { flexDirection: 'row', gap: 10 },
  loupe: {
    position: 'absolute',
    top: 8,
    borderRadius: LOUPE / 2,
    borderWidth: 2,
    borderColor: Colors.accent,
    overflow: 'hidden',
  },
  left: { left: 8 },
  right: { right: 8 },
});
