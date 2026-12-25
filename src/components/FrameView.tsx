import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { ringPoints, type Scene } from '@/camera/scene';
import { Colors, Fonts } from '@/constants/theme';
import { applyHomography, type Point, type Size } from '@/domain/geometry';

import { DetailSvg } from './DetailSvg';
import { PhotoLayer } from './PhotoLayer';

type Props = {
  /** The simulated scene, or null for a real camera. */
  scene: Scene | null;
  frame: Size;
  width: number;
  height: number;
  /** Part of the frame to show, in frame pixels. */
  viewBox?: string;
  /** A real picture from the camera; null before the first one. */
  photo?: string | null;
  children?: ReactNode;
};

export const svgPoints = (points: Point[]): string => points.map((p) => `${p.x},${p.y}`).join(' ');

/** The camera's captured frame, real or simulated; children are drawn in frame pixels. */
export function FrameView({ scene, frame, width, height, viewBox, photo, children }: Props) {
  const { width: w, height: h } = frame;
  return (
    <DetailSvg width={width} height={height} viewBox={viewBox ?? `0 0 ${w} ${h}`}>
      {photo && <PhotoLayer uri={photo} width={w} height={h} />}
      {!photo && scene && <SimulatedFrame scene={scene} width={w} height={h} />}
      {!photo && !scene && <NoPicture width={w} height={h} />}
      {children}
    </DetailSvg>
  );
}

/** Stands in for a real camera's picture until the first one arrives. Drawn inside an Svg. */
export function NoPicture({ width, height }: Size) {
  const { t } = useTranslation();
  return (
    <>
      <Rect width={width} height={height} fill={Colors.surface} />
      <SvgText x={width / 2} y={height / 2} textAnchor="middle" fontSize={width / 20} fontFamily={Fonts.medium} fill={Colors.muted}>
        {t('zoom.waiting')}
      </SvgText>
    </>
  );
}

function SimulatedFrame({ scene, width: w, height: h }: Size & { scene: Scene }) {
  const ground = h * 0.66;
  return (
    <>
      <Rect width={w} height={h} fill="#59634f" />
      <Rect y={ground} width={w} height={h - ground} fill="#6e6247" />
      <Path
        d={`M${w * 0.27} ${ground}L${w * 0.24} ${h}M${w * 0.77} ${ground}L${w * 0.81} ${h}`}
        stroke="#3c2f1f"
        strokeWidth={w * 0.034}
      />
      <Polygon points={svgPoints(scene.paper)} fill={Colors.paper} />
      {scene.rings.map((ring) => (
        <Polygon
          key={ring.radius}
          points={svgPoints(ringPoints(ring.centre, ring.radius).map((p) => applyHomography(scene.toFrame, p)))}
          fill={ring.filled ? Colors.ink : 'none'}
          stroke={Colors.ink}
          strokeWidth={w * 0.008}
        />
      ))}
    </>
  );
}
