import Svg, { Path } from 'react-native-svg';

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const tile = (x: number, y: number) =>
  `M${x} ${y + 1.5}a1.5 1.5 0 0 1 1.5-1.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1-1.5 1.5h-3.5a1.5 1.5 0 0 1-1.5-1.5z`;

const ICONS = {
  add: `${circle(12, 12, 9)}M12 8v8M8 12h8`,
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
  earlier: 'M15 5l-7 7 7 7',
  later: 'M9 5l7 7-7 7',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  sight: `${circle(12, 12, 7)}M12 2v6M12 16v6M2 12h6M16 12h6`,
  options: `M4 7h10M18 7h2M4 17h2M10 17h10${circle(16, 7, 2)}${circle(8, 17, 2)}`,
  back: 'M19 12H5M11 6l-6 6 6 6',
  group: `${circle(8, 9, 3)}${circle(16, 9, 3)}${circle(12, 16, 3)}`,
  tick: 'M5 12l5 5 9-10',
  audio: 'M4 9v6h4l5 4V5L8 9H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11',
  effects: `${circle(12, 12, 3)}M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1`,
  language: `${circle(12, 12, 9)}M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z`,
  recalibrate: `M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5${circle(12, 12, 3)}`,
  reset: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
  menu: `${tile(4, 4)}${tile(13.5, 4)}${tile(4, 13.5)}${tile(13.5, 13.5)}`,
  close: 'M6 6l12 12M18 6L6 18',
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size, color }: { name: IconName; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={ICONS[name]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
