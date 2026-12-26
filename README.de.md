# Shurfa

[English](README.md) | [العربية](README.ar.md)

[![Ein zwölfstöckiger Turm am Meer in der Abenddämmerung, einige Fenster leuchten](docs/tower.jpg)](https://alfares8.github.io/shurfa-tower/?lang=de)

**Ausprobieren: <https://alfares8.github.io/shurfa-tower/?lang=de>**

Eine Verkaufsseite für einen Turm, den es noch nicht gibt. Jedes helle Fenster ist eine freie Wohnung. Käufer gehen um den Turm, bewegen die Sonne, wählen Zimmer und Preis, und die Fenster antworten. Dann stellen sie sich auf den Balkon einer Wohnung und sehen, was sie von dort sehen würden.

[![Der Blick von einem Balkon im siebten Stock: zwei Sessel, Segelboote und die Sonne knapp über dem Meer](docs/balcony.jpg)](https://alfares8.github.io/shurfa-tower/?lang=de&flat=7F)

*Shurfa* ist Arabisch für Balkon.

## Aufbau

| Ordner | Aufgabe | Werkzeuge |
| --- | --- | --- |
| `packages/core` | Form des Turms, Wohnungen, Sonnenstand, Suche, Reservierungen | TypeScript, Zod |
| `apps/web` | Die Seite und die 3D-Szene | React, TypeScript, Tailwind CSS, Three.js, GSAP, Framer Motion |
| `apps/api` | Freie Wohnungen, Reservierungen, Live-Aktualisierung | Node.js, Express, SQLite |

## Starten

Voraussetzung ist Node.js ab Version 22.13.

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

In einem zweiten Terminal:

```bash
VITE_API_URL=http://localhost:4000 npm run dev:web
```

Ohne `VITE_API_URL` läuft die Seite als Demo und sendet nichts. Tests startet `npm test`.

## Warum so gebaut

- **Der Turm ist eine Formel.** 3D-Modell, Grundrisse, Flächen, Preise und Sonnenstunden kommen aus `tower.ts` und beschreiben deshalb immer dasselbe Gebäude.
- **Die Sonne ist echt.** Ihr Stand folgt den Formeln des US Naval Observatory. „Sonne auf dem Balkon“ weiß auch, wann der Balkon darüber im Weg ist.
- **Die Zimmer gibt es nicht.** Hinter dem Glas stehen weder Möbel noch Wände. Ein Shader rechnet für jeden Bildpunkt aus, worauf der Blick treffen würde.
- **Ein Licht ist ein Byte.** Der Zustand aller Wohnungen ist eine kleine Textur.
- **Keine Bilddateien.** Himmel, Wolken, Wasser, Palmen und Stadt zeichnet der Code. Die Seite lädt rund 400 kB.
- **Schwache Grafikchips bleiben flüssig.** Unter 48 Bildern pro Sekunde senkt die Szene Auflösung, Spiegelung und Leuchten.
- **Eine zweite Reservierung verweigert die Datenbank.** Die Wohnung ist der Primärschlüssel.
- **Es geht auch ohne 3D.** Alle Wohnungen stehen auch in einer Liste, für Tastatur, Screenreader und alte Geräte.
- **Zwölf Sprachen, je eine Datei.** Fehlt ein Text, bricht der Build ab.

## Grenzen

- Turm, Wohnungen und Preise sind erfunden.
- Die veröffentlichte Seite ist eine Demo. Reservierungen bleiben im Browser und sind nach dem Neuladen weg. Die API läuft auf dem eigenen Rechner oder bei jedem Node.js-Hoster.
- Die Wände in den Wohnungen sind nicht geplant, der Grundriss zeigt nur den Umriss.
- Die neun Übersetzungen außer Arabisch, Englisch und Deutsch sollte ein Muttersprachler lesen, bevor ein echtes Projekt sie nutzt.

Gebaut mit Hilfe von Claude (KI).
