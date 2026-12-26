# Shurfa

[العربية](README.ar.md) | [Deutsch](README.de.md)

*Shurfa* is Arabic for balcony. This is the sales page of a tower that exists only on paper.

[![A twelve-storey tower by the sea at dusk. Some of its windows are lit](docs/tower.jpg)](https://alfares8.github.io/shurfa-tower/?lang=en)

Live demo: <https://alfares8.github.io/shurfa-tower/?lang=en>

Every lit window belongs to a flat that is still free. Visitors walk around the tower and set the time of day, the number of rooms and a price limit. The windows of flats that do not fit go dark. From there they can step onto a balcony and look at the view they would have.

[![The view from a balcony on the seventh floor: two armchairs, sailing boats and the sun just above the sea](docs/balcony.jpg)](https://alfares8.github.io/shurfa-tower/?lang=en&flat=7F)

## The building

`packages/core/src/tower.ts` describes the front and the wavy balconies with a few formulas. The 3D model, the floor plans, the areas, the prices and the hours of sun are all calculated from them. Move a corner there and the price of the flat behind it changes too.

The position of the sun follows the low-precision formulas of the US Naval Observatory, for a coast at 25 degrees north. Whether a balcony has sun is found out with rays from the balcony to the sun. The balcony one floor up can be in their way.

## The scene

There are no rooms behind the glass. For every pixel of a window a shader follows the line of sight into an imaginary box and paints what it would hit there: wall, floor, sofa or curtain. A small texture with one texel per flat says which flats are lit.

Sky, clouds, water, palms and the city are calculated as well. The page needs no picture files and loads about 400 kB. When the scene falls below 48 frames per second it lowers resolution, reflections and glow. `?quality=0` to `?quality=3` pins one of the four steps, which helps with testing.

All flats are also in a list, for browsers without WebGL, for keyboards and for screen readers.

## Reservations

A reservation holds a flat for 48 hours. The flat is the primary key in SQLite, so there is never more than one. In the tests twenty buyers reserve the same flat at once, and one of them gets it. Open pages follow `GET /api/taken/events` and learn which flats are gone, without names.

## Running it

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

And in a second terminal:

```bash
VITE_API_URL=http://localhost:4000 npm run dev:web
```

This needs Node.js 22.13 or newer. Without `VITE_API_URL` the page runs as a demo and sends nothing. Tests start with `npm test`.

The rules are in `packages/core`, the page in `apps/web` (React, Tailwind CSS, Three.js, GSAP, Framer Motion) and the server in `apps/api` (Express, SQLite). Each of the twelve languages is one file in `apps/web/src/i18n`.

## Limits

Tower, flats and prices are invented. The inner walls of the flats were never planned, so the floor plans only show the outline. The live page has no server behind it, and reservations are gone after a reload. Nine of the twelve translations are still waiting for a native speaker.

Built with the help of Claude (AI).
