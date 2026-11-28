# Tuba (War Tuba)

`instruments/war-tuba.mjs` spielt War Tuba, eine Tuba, gespielt von Jakub Lewicki und aufgenommen von Drogomir Smolken.

```js
import { render, meta } from './instruments/war-tuba.mjs';
// meta.range: [26,58]
const note = render({ midi: 42, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Die Bibliothek enthält gehaltene Töne, Staccato und Staccatissimo, jeweils über ein Kondensator- und ein dynamisches Mikrofon. Verwendet werden die gehaltenen Töne über das Kondensatormikrofon (`Samples/*_sus_cnd.wav`), eine Lautstärke.

## Aufbereitung

9 Stützpunkte von F1 bis F3, eine Velocity-Stufe, zusammen 9 Mono-Samples (1,6 MB). Spielbar von D1 bis A#3; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,15 s aus. Die Benennung liegt eine Oktave zu tief und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/war-tuba.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs war-tuba`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer War Tuba von Karoryfer Lecolds (Tuba: Jakub Lewicki, Aufnahme: Drogomir Smolken), https://github.com/sfzinstruments/karoryfer.war-tuba. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2017 Karoryfer Lecolds. Details und Quelldateien in `samples/war-tuba/README.md`.
