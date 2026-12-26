# Shurfa

[English](README.md) | [العربية](README.ar.md)

*Shurfa* ist Arabisch für Balkon. Das hier ist die Verkaufsseite eines Turms, den es nur auf dem Papier gibt.

[![Ein zwölfstöckiger Turm am Meer in der Abenddämmerung, einige Fenster leuchten](docs/tower.jpg)](https://alfares8.github.io/shurfa-tower/?lang=de)

Demo: <https://alfares8.github.io/shurfa-tower/?lang=de>

Jedes helle Fenster gehört zu einer Wohnung, die noch frei ist. Besucher gehen um den Turm und stellen Uhrzeit, Zimmerzahl und Preisgrenze ein. Die Fenster unpassender Wohnungen werden dunkel. Von dort geht es auf den Balkon, mit dem Blick, den man später hätte.

[![Der Blick von einem Balkon im siebten Stock: zwei Sessel, Segelboote und die Sonne knapp über dem Meer](docs/balcony.jpg)](https://alfares8.github.io/shurfa-tower/?lang=de&flat=7F)

## Das Gebäude

`packages/core/src/tower.ts` beschreibt die Front und die geschwungenen Balkone mit ein paar Formeln. 3D-Modell, Grundrisse, Flächen, Preise und Sonnenstunden werden daraus berechnet. Wer dort eine Ecke verschiebt, ändert auch den Preis der Wohnung dahinter.

Der Sonnenstand folgt den einfachen Formeln des US Naval Observatory, für eine Küste auf 25 Grad Nord. Ob ein Balkon Sonne hat, zeigen Strahlen vom Balkon zur Sonne. Der Balkon darüber kann ihnen im Weg sein.

## Die Szene

Hinter dem Glas gibt es keine Zimmer. Ein Shader verfolgt für jeden Bildpunkt eines Fensters den Blick in einen gedachten Kasten und malt, was er dort treffen würde: Wand, Boden, Sofa oder Vorhang. Eine kleine Textur mit einem Texel je Wohnung sagt, wo Licht brennt.

Auch Himmel, Wolken, Wasser, Palmen und Stadt sind berechnet. Die Seite braucht keine Bilddateien und lädt rund 400 kB. Fällt die Szene unter 48 Bilder pro Sekunde, senkt sie Auflösung, Spiegelung und Leuchten. `?quality=0` bis `?quality=3` hält eine der vier Stufen fest, das hilft beim Testen.

Alle Wohnungen stehen auch in einer Liste, für Browser ohne WebGL, für Tastatur und Screenreader.

## Reservierungen

Eine Reservierung hält die Wohnung 48 Stunden. In SQLite ist die Wohnung der Primärschlüssel, also gibt es nie mehr als eine. Im Test reservieren zwanzig Käufer gleichzeitig dieselbe Wohnung, und einer bekommt sie. Offene Seiten hören auf `GET /api/taken/events` und erfahren, welche Wohnungen weg sind, ohne Namen.

## Starten

```bash
npm install
cp apps/api/.env.example apps/api/.env
npm run dev:api
```

Und in einem zweiten Terminal:

```bash
VITE_API_URL=http://localhost:4000 npm run dev:web
```

Voraussetzung ist Node.js ab Version 22.13. Ohne `VITE_API_URL` läuft die Seite als Demo und sendet nichts. Die Tests startet `npm test`.

Die Regeln liegen in `packages/core`, die Seite in `apps/web` (React, Tailwind CSS, Three.js, GSAP, Framer Motion), der Server in `apps/api` (Express, SQLite). Jede der zwölf Sprachen ist eine Datei in `apps/web/src/i18n`.

## Grenzen

Turm, Wohnungen und Preise sind erfunden. Die Innenwände der Wohnungen hat niemand geplant, deshalb zeigen die Grundrisse nur den Umriss. Hinter der veröffentlichten Seite steht kein Server, Reservierungen sind nach dem Neuladen weg. Neun der zwölf Übersetzungen warten noch auf einen Muttersprachler.

Gebaut mit Hilfe von Claude (KI).
