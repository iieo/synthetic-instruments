# Baritonsaxophon (Bear Sax)

`instruments/bear-sax.mjs` spielt Bear Sax, ein Conn-Baritonsaxophon von 1926.

```js
import { render, meta } from './instruments/bear-sax.mjs';
// meta.range: [36,72]
const note = render({ midi: 54, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Neben Staccato, Marcato, Subtone und Growl enthält die Bibliothek gehaltene Töne in zwei Lautstärken. Verwendet werden diese (`Samples/*_looped_p.wav` und `_f.wav`).

## Aufbereitung

11 Stützpunkte von C#2 bis G4, zwei Velocity-Stufen, zusammen 22 Mono-Samples (2,9 MB). Spielbar von C2 bis C5; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,12 s aus. Die Stufen sind p und f. Die Benennung liegt eine Oktave zu tief und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/bear-sax.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs bear-sax`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Bear Sax von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.bear-sax. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2017 Karoryfer Lecolds. Details und Quelldateien in `samples/bear-sax/README.md`.
