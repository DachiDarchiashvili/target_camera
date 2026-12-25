import type { ReactNode } from 'react';
import { Circle, G, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { ringPoints, unitSquare, type Scene } from '@/camera/scene';
import { Colors, Fonts } from '@/constants/theme';
import { frameToTarget, isSilhouette, type Calibration } from '@/domain/calibration';
import { applyHomography, compose, type Point } from '@/domain/geometry';
import type { Hit } from '@/domain/hits';
import { silhouetteOutline } from '@/domain/silhouette';

import { DetailSvg } from './DetailSvg';
import { NoPicture, svgPoints } from './FrameView';
import { PhotoLayer } from './PhotoLayer';

/** View size for a target, no side longer than `max`; `scale` is view pixels per millimetre. */
export function targetViewSize({ widthCm, heightCm }: Calibration, max: number) {
  const scale = max / (Math.max(widthCm, heightCm) * 10);
  return { width: widthCm * 10 * scale, height: heightCm * 10 * scale, scale };
}

type Props = {
  calibration: Calibration;
  /** The simulated target, or null for a real camera. */
  scene: Scene | null;
  maxSize: number;
  hits?: Hit[];
  /** Number shown on the first of `hits`. */
  firstNumber?: number;
  selectedId?: number | null;
  /** The real target picture, already straightened by the camera; null before the first one. */
  photo?: string | null;
  /** Radius of a hit marker in view pixels. */
  markerRadius?: number;
  /** Scales markers and strokes; 1 / zoom keeps their size on screen inside a Zoomable. */
  markScale?: number;
  /** Drawn over the target, in view pixels. */
  children?: ReactNode;
};

/** The perspective-corrected target with numbered hits. */
export function TargetView({
  calibration,
  scene,
  maxSize,
  hits = [],
  firstNumber = 1,
  selectedId,
  photo,
  markerRadius = 10,
  markScale = 1,
  children,
}: Props) {
  const { width, height, scale } = targetViewSize(calibration, maxSize);
  const radius = markerRadius * markScale;
  return (
    <DetailSvg width={width} height={height}>
      {photo && <PhotoLayer uri={photo} width={width} height={height} />}
      {!photo && scene && <SimulatedTarget scene={scene} calibration={calibration} width={width} height={height} scale={scale} />}
      {!photo && !scene && <NoPicture width={width} height={height} />}
      {isSilhouette(calibration.shape) && (
        <Polygon
          points={svgPoints(silhouetteOutline(calibration.shape).map((p) => ({ x: p.x * width, y: p.y * height })))}
          fill="none"
          stroke={Colors.accent}
          strokeOpacity={0.8}
          strokeWidth={2 * markScale}
          strokeDasharray={`${8 * markScale} ${5 * markScale}`}
        />
      )}
      {hits.map((hit, i) => {
        const selected = hit.id === selectedId;
        const newest = i === hits.length - 1;
        return (
          <G key={hit.id}>
            <Circle
              cx={hit.x * scale}
              cy={hit.y * scale}
              r={radius}
              fill={Colors.hit}
              fillOpacity={0.5}
              stroke={selected ? Colors.accent : newest ? '#fff' : 'none'}
              strokeWidth={(selected ? 4 : 2) * (radius / 10)}
            />
            {/* Drawn twice: a dark outline underneath keeps the number readable. */}
            {['#000', 'none'].map((stroke) => (
              <SvgText
                key={stroke}
                x={hit.x * scale}
                y={hit.y * scale + radius * 0.35}
                textAnchor="middle"
                fontSize={radius}
                fontFamily={Fonts.semibold}
                fill="#fff"
                stroke={stroke}
                strokeWidth={2.5 * (radius / 10)}
              >
                {firstNumber + i}
              </SvgText>
            ))}
          </G>
        );
      })}
      {children}
    </DetailSvg>
  );
}

type SimulatedProps = { scene: Scene; calibration: Calibration; width: number; height: number; scale: number };

/** The simulated paper and rings as the calibration would straighten them, with a cross on the true centre. */
function SimulatedTarget({ scene, calibration, width, height, scale }: SimulatedProps) {
  const toTarget = compose(frameToTarget(calibration), scene.toFrame);
  const toView = (p: Point) => {
    const mm = applyHomography(toTarget, p);
    return { x: mm.x * scale, y: mm.y * scale };
  };
  const centre = toView({ x: 0.5, y: 0.5 });
  return (
    <>
      <Rect width={width} height={height} fill="#59634f" />
      <Polygon points={svgPoints(unitSquare.map(toView))} fill={Colors.paper} />
      {scene.rings.map((ring) => (
        <Polygon
          key={ring.radius}
          points={svgPoints(ringPoints(ring.centre, ring.radius).map(toView))}
          fill={ring.filled ? Colors.ink : 'none'}
          stroke={Colors.ink}
          strokeWidth={2}
        />
      ))}
      <Path d={`M${centre.x - 14} ${centre.y}h28M${centre.x} ${centre.y - 14}v28`} stroke="#fff" strokeWidth={1.5} />
    </>
  );
}
