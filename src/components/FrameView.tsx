import type { ReactNode } from 'react';
import Svg, { G, Image as SvgImage, Path, Polygon, Rect } from 'react-native-svg';

import { ringPoints, type Scene } from '@/camera/scene';
import { Colors } from '@/constants/theme';
import { applyHomography, type Point, type Size } from '@/domain/geometry';

type Props = {
  scene: Scene;
  frame: Size;
  width: number;
  height: number;
  /** Part of the frame to show, in frame pixels. */
  viewBox?: string;
  /** A real picture from the camera, drawn instead of the simulated scene. */
  photo?: string | null;
  children?: ReactNode;
};

export const svgPoints = (points: Point[]): string => points.map((p) => `${p.x},${p.y}`).join(' ');

/** The camera's captured frame, real or simulated; children are drawn in frame pixels. */
export function FrameView({ scene, frame, width, height, viewBox, photo, children }: Props) {
  const { width: w, height: h } = frame;
  const ground = h * 0.66;
  return (
    <Svg width={width} height={height} viewBox={viewBox ?? `0 0 ${w} ${h}`}>
      {photo ? (
        <SvgImage href={{ uri: photo }} width={w} height={h} preserveAspectRatio="none" />
      ) : (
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
          <G key={ring.radius}>
            <Polygon
              points={svgPoints(ringPoints(ring.centre, ring.radius).map((p) => applyHomography(scene.toFrame, p)))}
              fill={ring.filled ? Colors.ink : 'none'}
              stroke={Colors.ink}
              strokeWidth={w * 0.008}
            />
          </G>
        ))}
        </>
      )}
      {children}
    </Svg>
  );
}
