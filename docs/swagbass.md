# E-Bass Flatwound (Swagbass)

`instruments/swagbass.mjs` spielt Swagbass, einen Ibanez BTB-400QM mit alten Flatwound-Saiten.

```js
import { render, meta } from './instruments/swagbass.mjs';
// meta.range: [21,72]
const note = render({ midi: 47, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Quintenstimmung C G D A, die tiefe Saite zusätzlich auf A heruntergestimmt. Aufgenommen direkt über den Halstonabnehmer, Klangregelung neutral. Drei Lautstärken mit vier Varianten. Grundlage ist `swagbass_clean.sfz`.

## Aufbereitung

16 Stützpunkte von A0 bis A4, zwei Velocity-Stufen, zusammen 32 Mono-Samples (3,3 MB). Spielbar von A0 bis C5; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,12 s. Die Stufen sind p und f, die dritte Stufe (fff) bleibt weg. Im Bass sind die Samples auf 1,4 s begrenzt, darüber auf 1 s.

Die Zonenkarte steht in `instruments/sampled/maps/swagbass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs swagbass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Swagbass von Karoryfer Lecolds (D. Smolken), https://github.com/sfzinstruments/karoryfer.swagbass. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2014 Karoryfer Lecolds. Details und Quelldateien in `samples/swagbass/README.md`.
