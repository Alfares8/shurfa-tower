import { balconyOf, planOf, type Flat, type Point, type SunPosition } from '@shurfa/core';
import { useMemo } from 'react';
import { useLocale } from '../i18n/index.ts';

const path = (points: readonly Point[]): string => `M${points.map(({ x, z }) => `${x.toFixed(2)} ${z.toFixed(2)}`).join('L')}Z`;

interface PlanProps {
  readonly flat: Flat;
  readonly sun: SunPosition;
}

/** The flat from above, north at the top, with the sun where it stands right now. */
export function Plan({ flat, sun }: PlanProps) {
  const { texts } = useLocale();
  const { rooms, balcony, center, reach } = useMemo(() => {
    const plan = planOf(flat);
    const terrace = balconyOf(flat);
    const all = [...plan, ...terrace];
    const [west, east] = [Math.min(...all.map(({ x }) => x)), Math.max(...all.map(({ x }) => x))];
    const [north, south] = [Math.min(...all.map(({ z }) => z)), Math.max(...all.map(({ z }) => z))];
    return { rooms: path(plan), balcony: path(terrace), center: { x: (west + east) / 2, z: (north + south) / 2 }, reach: Math.hypot(east - west, south - north) / 2 };
  }, [flat]);
  const orbit = reach + 2.6;
  const box = orbit + 2;
  const angle = (sun.azimuth * Math.PI) / 180;

  return (
    <svg viewBox={`${center.x - box} ${center.z - box} ${box * 2} ${box * 2}`} className="size-28 shrink-0 min-[360px]:size-40" role="img" aria-label={texts.plan}>
      <circle cx={center.x} cy={center.z} r={orbit} className="fill-none stroke-cream/25" strokeWidth={0.12} strokeDasharray="0.5 0.7" />
      <path d={balcony} className="fill-lamp/35 stroke-lamp" strokeWidth={0.16} />
      <path d={rooms} className="fill-cream/12 stroke-cream" strokeWidth={0.34} strokeLinejoin="round" />
      <path d={`M${center.x} ${center.z - orbit - 1}l0.8 1.8h-1.6z`} className="fill-cream" />
      <circle
        cx={center.x + Math.sin(angle) * orbit}
        cy={center.z - Math.cos(angle) * orbit}
        r={1.1}
        className={sun.altitude > 0 ? 'fill-lamp' : 'fill-dusk stroke-cream/60'}
        strokeWidth={0.2}
      />
    </svg>
  );
}
