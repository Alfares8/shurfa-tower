import { daylight, sunAt, SEASONS, type Season, type Span } from '@shurfa/core';
import { useMemo } from 'react';
import { formatTime, useLocale } from '../i18n/index.ts';

export const DAY: Span = { start: 5 * 60, end: 22 * 60 };
const WIDTH = 600;
const HEIGHT = 74;
const HORIZON = 56;
const SEASON_IDS = Object.keys(SEASONS) as Season[];

const xOf = (minute: number): number => ((minute - DAY.start) / (DAY.end - DAY.start)) * WIDTH;
const yOf = (season: Season, minute: number): number => {
  const { altitude } = sunAt(season, minute);
  return altitude > 0 ? HORIZON - (altitude / 90) * (HORIZON - 9) : HORIZON - Math.max(altitude, -60) * 0.26;
};

/** A point of the drawing in percent, for the parts that must not shrink with it. */
const place = (minute: number, y: number) => ({ left: `${(xOf(minute) / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` });

function curve(season: Season, { start, end }: Span): string {
  const points: string[] = [];
  for (let minute = start; minute < end; minute += 10) points.push(`${xOf(minute).toFixed(1)} ${yOf(season, minute).toFixed(1)}`);
  points.push(`${xOf(end).toFixed(1)} ${yOf(season, end).toFixed(1)}`);
  return `M${points.join('L')}`;
}

interface SunArcProps {
  readonly season: Season;
  readonly minute: number;
  /** When the sun reaches the balcony of the chosen flat. */
  readonly sunny: readonly Span[];
  readonly playing: boolean;
  readonly onMinute: (minute: number) => void;
  readonly onSeason: (season: Season) => void;
  readonly onPlay: () => void;
}

/** The way of the sun over the day, as a slider. A real range input lies on top of the drawing. */
export function SunArc({ season, minute, sunny, playing, onMinute, onSeason, onPlay }: SunArcProps) {
  const { texts } = useLocale();
  const day = useMemo(() => curve(season, DAY), [season]);
  const light = useMemo(() => daylight(season), [season]);
  const up = minute > light.start && minute < light.end;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:flex-nowrap">
      <button
        type="button"
        aria-pressed={playing}
        aria-label={texts.play}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-cream hover:bg-cream hover:text-dusk"
        onClick={onPlay}
      >
        <svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden="true">
          {playing ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M4 1.800 14 8 4 14.200z" />}
        </svg>
      </button>

      <div className="relative order-last mb-5 w-full sm:order-none sm:mb-2" dir="ltr">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full overflow-visible" aria-hidden="true">
          <line x1={0} x2={WIDTH} y1={HORIZON} y2={HORIZON} className="stroke-cream/35" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <path d={day} className="fill-none stroke-cream/55" strokeWidth={1.5} strokeDasharray="2 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {sunny.map((span) => (
            <path key={span.start} d={curve(season, span)} className="fill-none stroke-lamp" strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {[light.start, light.end].map((time) => (
          <span key={time} className="absolute mt-3.5 -translate-x-1/2 text-xs leading-none tabular-nums" style={place(time, HORIZON)} aria-hidden="true">
            {formatTime(time)}
          </span>
        ))}
        <span
          className={`absolute size-5 -translate-1/2 rounded-full border-[1.5px] ${up ? 'border-lamp bg-lamp' : 'border-cream bg-dusk'}`}
          style={place(minute, yOf(season, minute))}
          aria-hidden="true"
        />
        <input
          type="range"
          aria-label={texts.time}
          aria-valuetext={formatTime(Math.round(minute))}
          min={DAY.start}
          max={DAY.end}
          step={5}
          value={minute}
          className="absolute -inset-x-2 inset-y-0 h-full w-[calc(100%+1rem)] cursor-grab touch-none opacity-0 focus-visible:opacity-20 active:cursor-grabbing"
          onChange={(event) => onMinute(Number(event.target.value))}
        />
      </div>

      <p className="w-16 shrink-0 text-center text-2xl font-medium tabular-nums" aria-hidden="true">{formatTime(Math.round(minute))}</p>

      <fieldset className="ms-auto flex shrink-0 gap-4 sm:ms-0">
        <legend className="sr-only">{texts.season}</legend>
        {SEASON_IDS.map((id) => (
          <label key={id} className="relative flex min-h-11 items-center text-soft has-checked:text-cream has-checked:underline has-checked:underline-offset-8 has-focus-visible:outline-2 has-focus-visible:outline-cream">
            <input type="radio" name="season" value={id} checked={id === season} onChange={() => onSeason(id)} className="sr-only" />
            {texts.seasons[id]}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
