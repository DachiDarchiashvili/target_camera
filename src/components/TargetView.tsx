import type { ReactNode } from 'react';
import Svg, { Circle, G, Image as SvgImage, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { ringPoints, type Scene } from '@/camera/scene';
import { Colors, Fonts } from '@/constants/theme';
import { frameToTarget, isSilhouette, type Calibration } from '@/domain/calibration';
import { applyHomography, compose, type Point } from '@/domain/geometry';
import type { Hit } from '@/domain/hits';
import { silhouetteOutline } from '@/domain/silhouette';

import { svgPoints } from './FrameView';

/** View size for a target, no side longer than `max`; `scale` is view pixels per millimetre. */
export function targetViewSize({ widthCm, heightCm }: Calibration, max: number) {
  const scale = max / (Math.max(widthCm, heightCm) * 10);
  return { width: widthCm * 10 * scale, height: heightCm * 10 * scale, scale };
}

type Props = {
  calibration: Calibration;
  scene: Scene;
  maxSize: number;
  hits?: Hit[];
  /** Number shown on the first of `hits`. */
  firstNumber?: number;
  selectedId?: number | null;
  /** The real target picture, already straightened by the camera; drawn instead of the simulated target. */
  photo?: string | null;
  /** Radius of a hit marker in view pixels. */
  markerRadius?: number;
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
  children,
}: Props) {
  const { width, height, scale } = targetViewSize(calibration, maxSize);
  const toTarget = compose(frameToTarget(calibration), scene.toFrame);
  const toView = (p: Point) => {
    const mm = applyHomography(toTarget, p);
    return { x: mm.x * scale, y: mm.y * scale };
  };
  const centre = toView({ x: 0.5, y: 0.5 });
  const paper = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }].map(toView);

  return (
    <Svg width={width} height={height}>
      {photo ? (
        <SvgImage href={{ uri: photo }} width={width} height={height} preserveAspectRatio="none" />
      ) : (
        <>
        <Rect width={width} height={height} fill="#59634f" />
        <Polygon points={svgPoints(paper)} fill={Colors.paper} />
        {scene.rings.map((ring) => (
          <Polygon
            key={ring.radius}
            points={svgPoints(ringPoints(ring.centre, ring.radius).map(toView))}
            fill={ring.filled ? Colors.ink : 'none'}
            stroke={Colors.ink}
            strokeWidth={2}
          />
        ))}
        </>
      )}
      {isSilhouette(calibration.shape) && (
        <Polygon
          points={svgPoints(silhouetteOutline(calibration.shape).map((p) => ({ x: p.x * width, y: p.y * height })))}
          fill="none"
          stroke={Colors.accent}
          strokeOpacity={0.8}
          strokeWidth={2}
          strokeDasharray="8 5"
        />
      )}
      <Path d={`M${centre.x - 14} ${centre.y}h28M${centre.x} ${centre.y - 14}v28`} stroke="#fff" strokeWidth={1.5} />
      {hits.map((hit, i) => {
        const selected = hit.id === selectedId;
        const newest = i === hits.length - 1;
        return (
          <G key={hit.id}>
            <Circle
              cx={hit.x * scale}
              cy={hit.y * scale}
              r={markerRadius}
              fill={Colors.hit}
              fillOpacity={0.5}
              stroke={selected ? Colors.accent : newest ? '#fff' : 'none'}
              strokeWidth={(selected ? 4 : 2) * (markerRadius / 10)}
            />
            {/* Drawn twice: a dark outline underneath keeps the number readable. */}
            {['#000', 'none'].map((stroke) => (
              <SvgText
                key={stroke}
                x={hit.x * scale}
                y={hit.y * scale + markerRadius * 0.35}
                textAnchor="middle"
                fontSize={markerRadius}
                fontFamily={Fonts.semibold}
                fill="#fff"
                stroke={stroke}
                strokeWidth={2.5 * (markerRadius / 10)}
              >
                {firstNumber + i}
              </SvgText>
            ))}
          </G>
        );
      })}
      {children}
    </Svg>
  );
}
