import { findFlat, FLATS, matches, sunAt, sunHours, type Flat, type Reservation, type Season, type Wishes } from '@shurfa/core';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { gsap } from 'gsap';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SalesClient } from './client/index.ts';
import { FlatDetails } from './components/FlatDetails.tsx';
import { LanguageSwitch } from './components/LanguageSwitch.tsx';
import { HIGHEST_PRICE, Search } from './components/Search.tsx';
import { DAY, SunArc } from './components/SunArc.tsx';
import { createLocale, LANGUAGES, LocaleContext, useLanguage } from './i18n/index.ts';
import { useTower } from './useTower.ts';

const EVERYTHING: Wishes = { rooms: [], maxPrice: HIGHEST_PRICE, sun: null };
const EVENING = 1114;
const SECONDS_PER_DAY = 24;
const WIDE = '(min-width: 64rem)';

interface Hover {
  readonly flat: Flat;
  readonly x: number;
  readonly y: number;
}

export function App({ client }: { readonly client: SalesClient }) {
  const [language, setLanguage] = useLanguage();
  const locale = useMemo(() => createLocale(language), [language]);
  const { texts, direction, price } = locale;

  const [wishes, setWishes] = useState(EVERYTHING);
  const [taken, setTaken] = useState<ReadonlySet<string>>(new Set());
  const [season, setSeason] = useState<Season>('spring');
  const [minute, setMinute] = useState(EVENING);
  const [playing, setPlaying] = useState(false);
  const [selected, setSelected] = useState<Flat | null>(() => findFlat(new URLSearchParams(location.search).get('flat') ?? ''));
  const [standing, setStanding] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [reservations, setReservations] = useState<readonly Reservation[]>([]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const pick = useCallback((flat: Flat | null) => {
    setSelected(flat);
    setStanding(false);
    setHover(null);
  }, []);
  const { scene, failed } = useTower(canvas, {
    onHover: (flat, { x, y }) => setHover(flat ? { flat, x, y } : null),
    onPick: pick,
  });

  const found = useMemo(() => FLATS.filter((flat) => !taken.has(flat.id) && matches(flat, wishes, season)), [taken, wishes, season]);
  const sun = useMemo(() => sunAt(season, minute), [season, minute]);

  useEffect(() => client.watch(setTaken), [client]);
  useEffect(() => scene?.playIntro(setMinute), [scene]);
  useEffect(() => scene?.setSun(sun), [scene, sun]);
  useEffect(() => scene?.setLamps((flat) => found.includes(flat)), [scene, found]);
  useEffect(() => scene?.select(selected), [scene, selected]);
  useEffect(() => scene?.stand(standing ? selected : null), [scene, standing, selected]);

  // The tower steps aside for the text, which stands on the side where reading starts.
  useEffect(() => {
    if (!scene) return;
    const wide = matchMedia(WIDE);
    const place = (): void => scene.setShift(wide.matches ? (direction === 'rtl' ? -0.15 : 0.15) : 0, wide.matches ? 0.03 : -0.02, true);
    place();
    wide.addEventListener('change', place);
    return () => wide.removeEventListener('change', place);
  }, [scene, direction]);

  useEffect(() => {
    const address = new URL(location.href);
    if (selected) address.searchParams.set('flat', selected.id);
    else address.searchParams.delete('flat');
    history.replaceState(null, '', address);
  }, [selected]);

  // A whole day in less than half a minute.
  useEffect(() => {
    if (!playing) return;
    const clock = { minute: minute >= DAY.end - 5 ? DAY.start : minute };
    const share = (DAY.end - clock.minute) / (DAY.end - DAY.start);
    const tween = gsap.to(clock, {
      minute: DAY.end,
      duration: SECONDS_PER_DAY * share,
      ease: 'none',
      onUpdate: () => setMinute(Math.round(clock.minute * 4) / 4),
      onComplete: () => setPlaying(false),
    });
    return () => void tween.kill();
    // Only starting and stopping matters; the time itself changes with every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  function setTime(next: number): void {
    setPlaying(false);
    setMinute(next);
  }

  function keepReservation(flat: Flat, reservation: Reservation | null): void {
    setReservations((all) => [...all.filter((other) => other.flat !== flat.id), ...(reservation ? [reservation] : [])]);
  }

  /** Stronger by day, when the sky behind the text is bright. */
  const shade = Math.min(Math.max(0.5 + (sun.altitude + 4) * 0.022, 0.5), 0.84);

  return (
    <LocaleContext value={locale}>
      <MotionConfig reducedMotion="user">
        <div className="lg:relative lg:h-dvh lg:overflow-hidden" style={{ '--shade': shade } as React.CSSProperties}>
          <section className="sticky top-0 h-[62svh] overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
            {failed ? (
              <p className="grid h-full place-items-center p-8 text-center lg:ps-[28rem]">{texts.noWebgl}</p>
            ) : (
              <canvas ref={canvas} className="absolute inset-0 size-full cursor-grab active:cursor-grabbing" role="img" aria-label={texts.scene} />
            )}
            <div className={`shade pointer-events-none absolute inset-0 transition-opacity duration-700 max-lg:hidden ${standing ? 'opacity-0' : ''}`} />
            {hover && !standing && (
              <p className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[160%] bg-dusk px-3 py-1.5 text-sm whitespace-nowrap" style={{ left: hover.x, top: hover.y }}>
                <strong className="font-semibold text-lamp" dir="ltr">{hover.flat.id}</strong>{' '}
                {taken.has(hover.flat.id) ? texts.sold : price(hover.flat.price)}
              </p>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-dusk/90 to-transparent px-5 pt-10 pb-3 sm:px-8 lg:pb-5 lg:ps-[29rem]">
              <SunArc
                season={season}
                minute={minute}
                sunny={selected ? sunHours(selected, season) : []}
                playing={playing}
                onMinute={setTime}
                onSeason={setSeason}
                onPlay={() => setPlaying((on) => !on)}
              />
            </div>
            <div className="absolute end-5 top-3 sm:end-8 lg:top-5">
              <LanguageSwitch language={language} label={texts.language} onChange={setLanguage} />
            </div>
            {standing && selected && (
              <button
                type="button"
                className="absolute start-5 top-3 min-h-12 bg-lamp px-5 font-semibold text-dusk hover:bg-[#ffce8c] sm:start-8 lg:top-5"
                onClick={() => setStanding(false)}
              >
                {texts.leave}
              </button>
            )}
          </section>

          <main
            className={`relative z-10 bg-dusk px-5 pt-6 pb-10 sm:px-8 lg:absolute lg:inset-y-0 lg:start-0 lg:w-[28rem] lg:overflow-y-auto lg:bg-transparent lg:py-6 lg:transition-[opacity,visibility] lg:duration-500 ${standing ? 'lg:invisible lg:opacity-0' : ''}`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={selected?.id ?? 'search'}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
              >
                {selected ? (
                  <FlatDetails
                    flat={selected}
                    taken={taken.has(selected.id)}
                    season={season}
                    sun={sun}
                    client={client}
                    reservation={reservations.find(({ flat }) => flat === selected.id) ?? null}
                    onReservation={(reservation) => keepReservation(selected, reservation)}
                    onStand={() => setStanding(true)}
                    onBack={() => pick(null)}
                  />
                ) : (
                  <>
                    <h1 className="pt-[0.18em] text-7xl leading-[1.2] font-bold">{texts.brand}</h1>
                    <p className="mt-2 mb-5 max-w-sm text-lg leading-relaxed text-pretty">{texts.intro}</p>
                    <Search wishes={wishes} found={found} onWishes={setWishes} onPick={pick} />
                    {client.demo && <p className="mt-4 text-sm text-soft">{texts.demo}</p>}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </MotionConfig>
    </LocaleContext>
  );
}
