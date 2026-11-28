# Streicher-Oszillator (String Cyborgs)

`instruments/string-cyborg.mjs` spielt einen Streicher-Oszillator aus String Cyborgs: gestrichene Kontrabasstöne, die Karoryfer als Rohmaterial für einen Synthesizer geschnitten hat.

```js
import { render, meta } from './instruments/string-cyborg.mjs';
// meta.range: [28,74]
const note = render({ midi: 51, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

String Cyborgs enthält drei Synthesizer (Zinc, Blackheart und Ironface). Verwendet werden die vollen Töne von Zinc (`Samples/zinc/full`), chromatisch über vier Oktaven. Filter und Hüllkurven des Originals bleiben weg, es bleibt der rohe gestrichene Ton.

## Aufbereitung

13 Stützpunkte von A0 bis A4, eine Velocity-Stufe, zusammen 13 Mono-Samples (2,2 MB). Spielbar von E1 bis D5; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,2 s aus. Die Benennung liegt eine Oktave zu hoch und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/string-cyborg.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs string-cyborg`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer String Cyborgs von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.string-cyborgs. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2016 Karoryfer Lecolds. Details und Quelldateien in `samples/string-cyborg/README.md`.
