# Dudelsack (Squidpipes)

`instruments/squidpipes.mjs` spielt Squidpipes, einen Dudelsack, dessen Sack aus dem Mantel eines großen Tintenfischs besteht.

```js
import { render, meta } from './instruments/squidpipes.mjs';
// meta.range: [55,96]
const note = render({ midi: 76, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Die Bibliothek enthält lange und kurze Töne der Melodiepfeife, jeweils sauber und schmutzig gespielt. Verwendet werden die langen sauberen Töne (`Samples/long_clean`), chromatisch und ohne Bordun.

## Aufbereitung

11 Stützpunkte von G3 bis B6, eine Velocity-Stufe, zusammen 11 Mono-Samples (2,1 MB). Spielbar von G3 bis C7; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,1 s aus. Die Benennung liegt eine Oktave zu hoch und wird korrigiert. Die Melodiepfeife schwankt leicht in der Tonhöhe, deshalb passen die Schleifen bei einigen Tönen nur mäßig.

Die Zonenkarte steht in `instruments/sampled/maps/squidpipes.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs squidpipes`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Squidpipes von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.squidpipes. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2019 Karoryfer Lecolds. Details und Quelldateien in `samples/squidpipes/README.md`.
