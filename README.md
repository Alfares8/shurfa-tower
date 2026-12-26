# Shurfa

[العربية](README.ar.md) | [Deutsch](README.de.md)

[![A twelve-storey tower by the sea at dusk. Some of its windows are lit](docs/tower.jpg)](https://alfares8.github.io/shurfa-tower/?lang=en)

**Try it: <https://alfares8.github.io/shurfa-tower/?lang=en>**

A sales page for a tower that has not been built yet. Every lit window is a free flat. Buyers walk around the tower, move the sun, choose rooms and price, and the windows answer. Then they step onto the balcony of a flat and see what they would see from there.

[![The view from a balcony on the seventh floor: two armchairs, sailing boats and the sun just above the sea](docs/balcony.jpg)](https://alfares8.github.io/shurfa-tower/?lang=en&flat=7F)

*Shurfa* is Arabic for balcony.

## What is where

| Folder | Job | Tools |
| --- | --- | --- |
| `packages/core` | Shape of the tower, flats, position of the sun, search, reservations | TypeScript, Zod |
| `apps/web` | The page and the 3D scene | React, TypeScript, Tailwind CSS, Three.js, GSAP, Framer Motion |
| `apps/api` | Free flats, reservations, live updates | Node.js, Express, SQLite |

## Run it

You need Node.js 22.13 or newer.

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

In a second terminal:

```bash
VITE_API_URL=http://localhost:4000 npm run dev:web
```

Without `VITE_API_URL` the page runs as a demo and sends nothing.

```bash
npm test
npm run typecheck
npm run build
```

## Decisions worth knowing

- **The tower is a formula.** `tower.ts` describes the front and the wave of the balconies. The 3D model, the floor plans, the areas, the prices and the hours of sun all come from it, so they always describe the same building.
- **The sun is real.** Its position follows the formulas of the US Naval Observatory for a coast at 25 degrees north. "Sun on the balcony" follows rays to the sun and knows when the balcony above is in the way.
- **The rooms are not there.** Behind the glass there is no furniture and no wall. For every pixel a shader follows the line of sight into a box and works out what it would meet. That is why the rooms shift correctly when the camera moves.
- **A light is one byte.** The state of all flats is one small texture. Switching a flat off changes a single texel, not the geometry.
- **No picture files.** Sky, clouds, water, palms and city are drawn by code. The page loads about 400 kB.
- **Weak graphics chips stay fluent.** Below 48 frames per second the scene steps down in resolution, reflections and glow. `?quality=0` to `?quality=3` fixes a step for tests.
- **The database refuses a second reservation.** The flat is the primary key. Twenty simultaneous buyers get one yes and nineteen friendly answers.
- **It works without 3D.** All flats are also in a list, for keyboards, screen readers and old devices.
- **Twelve languages, one file each.** Copy `apps/web/src/i18n/en.ts`, translate it, add one line to `index.ts`. A missing text fails the build.

## API

| Request | Answer |
| --- | --- |
| `GET /api/flats` | All flats with rooms, areas, views and prices |
| `GET /api/taken` | Flats that are sold or reserved, without names |
| `GET /api/taken/events` | The same list, sent again whenever it changes |
| `POST /api/reservations` | Holds a flat for 48 hours, or 409 if somebody was faster |
| `DELETE /api/reservations/:id` | Releases it, for whoever knows the random id |

## Limits

- The tower, its flats and its prices are made up.
- The live page is a demo. GitHub Pages only serves files, so reservations stay in the browser and are gone after a reload. The API runs on your own computer or any Node.js host.
- The walls inside the flats are not planned, so the floor plan shows the outline only.
- Only Arabic, English and German have been proofread. A native speaker should read the other languages before a real project uses them.

Built with the help of Claude (AI).
