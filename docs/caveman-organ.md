# Transistororgel (Caveman Cosmonaut)

`instruments/caveman-organ.mjs` spielt Caveman Cosmonaut, eine polnische Transistororgel Unitra B-11.

```js
import { render, meta } from './instruments/caveman-organ.mjs';
// meta.range: [50,96]
const note = render({ midi: 73, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Karoryfer hat jedes Register der Orgel chromatisch aufgenommen und daraus einen Synthesizer gebaut. Verwendet wird das Flötenregister (`Samples/flutes_*.wav`), ohne die Hüllkurven und Filter des Originals.

## Aufbereitung

11 Stützpunkte von G3 bis B6, eine Velocity-Stufe, zusammen 11 Mono-Samples (2,0 MB). Spielbar von D3 bis C7; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,08 s aus. Bei einigen hohen Tönen erkennt die Messung die Unteroktave, die Benennung bleibt dort, wie sie ist. Die Tonhöhenprüfung bestätigt sie.

Die Zonenkarte steht in `instruments/sampled/maps/caveman-organ.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs caveman-organ`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Caveman Cosmonaut von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.caveman-cosmonaut. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2019 Karoryfer Lecolds. Details und Quelldateien in `samples/caveman-organ/README.md`.
