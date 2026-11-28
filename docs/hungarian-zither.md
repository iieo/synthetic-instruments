# Ungarische Zither

`instruments/hungarian-zither.mjs` spielt eine ungarische Prim-Zither in G. Die synthetische Zither ist `zither`.

```js
import { render, meta } from './instruments/hungarian-zither.mjs';
// meta.range: [62,96]
const note = render({ midi: 79, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Ein rechteckiges Instrument mit über einem Dutzend Saiten, die meisten auf G gestimmt: zwei Melodiechöre, der Rest Bordun. Aufgenommen sind Abschläge, Aufschläge und die Melodiesaiten einzeln. Verwendet werden die Melodiesaiten (`Samples/mel`), jeweils die erste Variante.

## Aufbereitung

10 Stützpunkte von G4 bis A#6, eine Velocity-Stufe, zusammen 10 Mono-Samples (1,7 MB). Spielbar von D4 bis C7; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,6 s. Im Bass sind die Samples auf 2,4 s begrenzt, darüber auf 2 s.

Die Zonenkarte steht in `instruments/sampled/maps/hungarian-zither.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs hungarian-zither`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Hungarian Zither von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/hungarian_zither. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/hungarian-zither/README.md`.
