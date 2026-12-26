import { FLATS, type Flat, type Rooms, type SunWish, type Wishes } from '@shurfa/core';
import { memo } from 'react';
import { useLocale } from '../i18n/index.ts';
import { Toggle } from './Toggle.tsx';

const ROOMS: readonly Rooms[] = [1, 2, 3, 4];
const SUNS: readonly SunWish[] = ['morning', 'evening'];
const PRICES = FLATS.map(({ price }) => price);
export const PRICE_STEP = 10_000;
export const LOWEST_PRICE = Math.ceil(Math.min(...PRICES) / PRICE_STEP) * PRICE_STEP;
export const HIGHEST_PRICE = Math.ceil(Math.max(...PRICES) / PRICE_STEP) * PRICE_STEP;

interface SearchProps {
  readonly wishes: Wishes;
  readonly found: readonly Flat[];
  readonly onWishes: (wishes: Wishes) => void;
  readonly onPick: (flat: Flat) => void;
}

/** What the visitor wants. Every change is answered by the windows of the tower. */
export const Search = memo(function Search({ wishes, found, onWishes, onPick }: SearchProps) {
  const { texts, price, area, number } = useLocale();
  const { rooms, maxPrice, sun } = wishes;
  const toggleRooms = (size: Rooms, on: boolean): void => onWishes({ ...wishes, rooms: on ? [...rooms, size] : rooms.filter((other) => other !== size) });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1" role="group" aria-labelledby="rooms-label">
        <p id="rooms-label">{texts.rooms}</p>
        <div className="ms-auto flex gap-1.5">
          {ROOMS.map((size) => (
            <Toggle key={size} on={rooms.includes(size)} onChange={(on) => toggleRooms(size, on)}>
              {size}
            </Toggle>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1" role="group" aria-labelledby="sun-label">
        <p id="sun-label">{texts.sun}</p>
        <div className="ms-auto flex gap-1.5">
          {SUNS.map((time) => (
            <Toggle key={time} on={sun === time} onChange={(on) => onWishes({ ...wishes, sun: on ? time : null })}>
              {texts[time]}
            </Toggle>
          ))}
        </div>
      </div>

      <label>
        <span className="flex items-baseline justify-between gap-4">
          {texts.upTo}
          <span className="font-medium tabular-nums" aria-hidden="true">
            {price(maxPrice)}
          </span>
        </span>
        <input
          type="range"
          className="slider"
          min={LOWEST_PRICE}
          max={HIGHEST_PRICE}
          step={PRICE_STEP}
          value={maxPrice}
          aria-valuetext={price(maxPrice)}
          onChange={(event) => onWishes({ ...wishes, maxPrice: Number(event.target.value) })}
        />
      </label>

      <div className="border-t border-line pt-3">
        <p className="flex items-baseline justify-between gap-4" aria-live="polite">
          {texts.free}
          <span className="text-4xl font-semibold text-lamp tabular-nums">{number(found.length)}</span>
        </p>
        {found.length === 0 ? (
          <p className="mt-2 text-sm text-soft">{texts.none}</p>
        ) : (
          <details>
            <summary className="flex min-h-11 items-center text-sm underline underline-offset-4">{texts.list}</summary>
            <table className="w-full text-sm">
              <thead className="text-soft">
                <tr>
                  <th className="py-1 text-start font-normal">{texts.flat}</th>
                  <th className="py-1 text-start font-normal">{texts.rooms}</th>
                  <th className="py-1 text-start font-normal">{texts.area}</th>
                  <th className="py-1 text-end font-normal">{texts.price}</th>
                </tr>
              </thead>
              <tbody>
                {found.map((flat) => (
                  <tr key={flat.id} className="border-t border-line">
                    <td>
                      <button type="button" className="min-h-11 pe-3 font-medium text-lamp underline underline-offset-4" onClick={() => onPick(flat)}>
                        {flat.id}
                      </button>
                    </td>
                    <td className="tabular-nums">{number(flat.rooms)}</td>
                    <td className="tabular-nums">{area(flat.area)}</td>
                    <td className="text-end tabular-nums">{price(flat.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
    </div>
  );
});
