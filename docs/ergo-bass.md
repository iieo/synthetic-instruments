# Elektrischer Kontrabass (Ergo)

`instruments/ergo-bass.mjs` spielt einen Ergo, einen schlanken elektrischen Kontrabass ohne Resonanzkörper, gezupft.

```js
import { render, meta } from './instruments/ergo-bass.mjs';
// meta.range: [23,59]
const note = render({ midi: 41, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Gespielt und aufgenommen von D. Smolken, direkt über den Tonabnehmer. Aufgenommen sind gezupfte Töne im Abstand einer kleinen Terz in drei Lautstärken mit vier Varianten, dazu gestrichene Töne (hier nicht verwendet). Grundlage ist `ergo_pizz.sfz`.

## Aufbereitung

13 Stützpunkte von E0 bis F#3, zwei Velocity-Stufen, zusammen 26 Mono-Samples (2,8 MB). Spielbar von B0 bis B3; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,12 s. Die Stufen sind p und f. Jedes Sample ist auf 1,2 s begrenzt.

Die Zonenkarte steht in `instruments/sampled/maps/ergo-bass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs ergo-bass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Ergo von Karoryfer Lecolds (D. Smolken), https://github.com/sfzinstruments/karoryfer.ergo. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2014 Karoryfer Lecolds. Details und Quelldateien in `samples/ergo-bass/README.md`.
