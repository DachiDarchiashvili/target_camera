import { clickLabel, type ClickValue, type sightCorrection } from './sight';

type Correction = ReturnType<typeof sightCorrection>;

const cm = (mm: number) => `${(Math.abs(mm) / 10).toFixed(1)} cm`;
const clicks = (n: number, direction: string) =>
  `${n} ${n === 1 ? 'click' : 'clicks'} ${direction}`;

/** The three lines shown for a group: where it landed, the angular error, and what to turn. */
export function describeCorrection(c: Correction, click: ClickValue) {
  const turns = [c.windage, c.elevation]
    .filter((t) => t.clicks > 0)
    .map((t) => clicks(t.clicks, t.direction));
  const a = (n: number) => Math.abs(n).toFixed(2);
  return {
    miss: `${cm(c.right)} ${c.right < 0 ? 'left' : 'right'}, ${cm(c.low)} ${c.low < 0 ? 'high' : 'low'}`,
    angle: `Off by ${a(c.mrad.x)} / ${a(c.mrad.y)} mrad (${a(c.moa.x)} / ${a(c.moa.y)} MOA)`,
    adjust: turns.length
      ? `${turns.join(', ')} (${clickLabel(click)})`
      : 'On target, no change needed',
  };
}
