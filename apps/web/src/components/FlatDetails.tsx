import { FlatTaken, sunHours, type Flat, type Reservation, type Season, type SunPosition } from '@shurfa/core';
import { useState, type FormEvent } from 'react';
import type { SalesClient } from '../client/index.ts';
import { formatSpan, useLocale } from '../i18n/index.ts';
import { Plan } from './Plan.tsx';

interface FlatDetailsProps {
  readonly flat: Flat;
  readonly taken: boolean;
  readonly season: Season;
  readonly sun: SunPosition;
  readonly client: SalesClient;
  /** The visitor's own reservation of this flat. */
  readonly reservation: Reservation | null;
  readonly onReservation: (reservation: Reservation | null) => void;
  readonly onStand: () => void;
  readonly onBack: () => void;
}

export function FlatDetails({ flat, taken, season, sun, client, reservation, onReservation, onStand, onBack }: FlatDetailsProps) {
  const { texts, direction, price, area, number, list } = useLocale();
  const spans = sunHours(flat, season);
  return (
    <div className="grid gap-4">
      <button type="button" className="min-h-11 justify-self-start underline underline-offset-4" onClick={onBack}>
        {texts.back}
      </button>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-7xl leading-none font-semibold" dir="ltr">
            {flat.id}
          </h2>
          <p className="mt-3 text-xl font-medium text-lamp tabular-nums min-[360px]:text-2xl">{price(flat.price)}</p>
        </div>
        <Plan flat={flat} sun={sun} />
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
        <Fact label={texts.rooms}>{number(flat.rooms)}</Fact>
        <Fact label={texts.area}>{area(flat.area)}</Fact>
        <Fact label={texts.balcony}>{area(flat.balcony)}</Fact>
        <Fact label={texts.view}>{list(flat.views.map((view) => texts.views[view]))}</Fact>
        <Fact label={texts.sun}>{spans.length > 0 ? spans.map(formatSpan).join(direction === 'rtl' ? '، ' : ', ') : texts.noSun}</Fact>
      </dl>

      <button type="button" className="min-h-12 bg-lamp px-4 font-semibold text-dusk hover:bg-[#ffce8c]" onClick={onStand}>
        {texts.stand}
      </button>
      {taken && !reservation ? (
        <p className="text-soft">{texts.sold}</p>
      ) : (
        <Reserve flat={flat} client={client} reservation={reservation} onReservation={onReservation} />
      )}
    </div>
  );
}

function Fact({ label, children }: { readonly label: string; readonly children: React.ReactNode }) {
  return (
    <>
      <dt className="text-soft">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </>
  );
}

type Status = 'closed' | 'open' | 'sending' | 'taken' | 'failed';

function Reserve({ flat, client, reservation, onReservation }: Pick<FlatDetailsProps, 'flat' | 'client' | 'reservation' | 'onReservation'>) {
  const { texts, moment } = useLocale();
  const [status, setStatus] = useState<Status>('closed');

  async function reserve(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name')).trim();
    setStatus('sending');
    try {
      onReservation(await client.reserve({ flat: flat.id, name }));
      setStatus('closed');
    } catch (error) {
      setStatus(error instanceof FlatTaken ? 'taken' : 'failed');
    }
  }

  async function release(id: string): Promise<void> {
    try {
      await client.release(id);
      onReservation(null);
    } catch {
      setStatus('failed');
    }
  }

  if (reservation) {
    return (
      <div aria-live="polite">
        <p>{texts.reserved.replace('{until}', moment(new Date(reservation.until)))}</p>
        <button type="button" className="min-h-11 text-soft underline underline-offset-4" onClick={() => void release(reservation.id)}>
          {texts.release}
        </button>
        {client.demo && <p className="text-sm text-soft">{texts.demo}</p>}
      </div>
    );
  }
  if (status === 'closed') {
    return (
      <button type="button" className="min-h-12 border border-cream px-4 font-medium hover:bg-cream hover:text-dusk" onClick={() => setStatus('open')}>
        {texts.reserve}
      </button>
    );
  }
  return (
    <form className="grid gap-3" onSubmit={(event) => void reserve(event)}>
      <label className="text-sm">
        {texts.name}
        <input name="name" required minLength={2} maxLength={60} autoComplete="name" autoFocus className="mt-1 block h-12 w-full border border-cream bg-dusk px-3 text-base" />
      </label>
      {(status === 'taken' || status === 'failed') && <p role="alert" className="text-sm text-lamp">{texts[status]}</p>}
      <button type="submit" disabled={status === 'sending'} className="min-h-12 border border-cream bg-cream px-4 font-medium text-dusk disabled:opacity-60">
        {status === 'sending' ? texts.sending : texts.confirm}
      </button>
    </form>
  );
}
