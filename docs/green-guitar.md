# E-Gitarre clean (Green)

`instruments/green-guitar.mjs` spielt die grüne Gitarre aus Black And Green Guitars, eine E-Gitarre mit Single-Coil-Tonabnehmern, unverzerrt.

```js
import { render, meta } from './instruments/green-guitar.mjs';
// meta.range: [40,86]
const note = render({ midi: 64, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Normal angeschlagene Einzeltöne aus `Samples/green/ord/` (Dateien `twang_*`), die Stufen mf und f, jeweils der erste Round Robin. Die Auswahl geht nach den Dateinamen, nicht über eine SFZ-Datei.

## Aufbereitung

16 Stützpunkte von E2 bis C#6, zwei Velocity-Stufen, zusammen 32 Mono-Samples (7,1 MB). Spielbar von E2 bis D6; dazwischen werden die Stützpunkte umgestimmt. Unter C4 sind die Samples auf 3 s begrenzt, darüber auf 2,4 s. Die Töne klingen frei aus, beim Loslassen in 0,15 s. Die Stufen sind mf und f. Die Benennung liegt eine Oktave zu hoch und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/green-guitar.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs green-guitar`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Black And Green Guitars von Karoryfer Lecolds (Brian Wood), https://github.com/sfzinstruments/karoryfer.black-and-green-guitars. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2022 Karoryfer Lecolds. Details und Quelldateien in `samples/green-guitar/README.md`.
