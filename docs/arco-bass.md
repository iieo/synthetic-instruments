# Kontrabass gestrichen (Rubner)

`instruments/arco-bass.mjs` spielt einen gestrichenen Kontrabass: einen Otto-Rubner-Bass von 1958, gespielt und aufgenommen von D. Smolken.

```js
import { render, meta } from './instruments/arco-bass.mjs';
// meta.range: [24,60]
const note = render({ midi: 42, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Quintenstimmung (C G D A), Spirocore-Saiten, deutscher Bogen von F. G. Pfretzschner. Aufgenommen sind Auf- und Abstrich in fünf Lautstärken von C1 bis A3, dazu Geräusche, die hier nicht verwendet werden. Grundlage ist `d_smolken_rubner_bass_arco.sfz`, jeweils der erste Strich.

## Aufbereitung

10 Stützpunkte von C1 bis G3, zwei Velocity-Stufen, zusammen 20 Mono-Samples (2,7 MB). Spielbar von C1 bis C4; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,25 s aus. Die Stufen sind p und f. Die Schleife liegt im ruhigen Teil des Strichs nach dem Ansatz.

Die Zonenkarte steht in `instruments/sampled/maps/arco-bass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs arco-bass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

D. Smolken Double Bass von D. Smolken, https://github.com/sfzinstruments/dsmolken.double-bass. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2013 D. Smolken. Details und Quelldateien in `samples/arco-bass/README.md`.
