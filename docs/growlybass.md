# E-Bass Jazz (Growlybass)

`instruments/growlybass.mjs` spielt Growlybass, einen Squier Jazz Bass mit Roundwound-Saiten, mit den Fingern gespielt.

```js
import { render, meta } from './instruments/growlybass.mjs';
// meta.range: [23,68]
const note = render({ midi: 46, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Normale Stimmung E A D G, direkt aufgenommen mit beiden Tonabnehmern und allen Reglern auf zehn. Gehaltene Töne haben vier Lautstärken und vier Varianten. Grundlage ist `growlybass_clean.sfz` ohne die Geräusche beim Loslassen.

## Aufbereitung

12 Stützpunkte von C#1 bis D#4, zwei Velocity-Stufen, zusammen 24 Mono-Samples (2,5 MB). Spielbar von B0 bis G#4; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,12 s. Verwendet werden die zweite und die vierte Lautstärke (p und ff). Die Benennung der Bibliothek liegt eine Oktave zu hoch und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/growlybass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs growlybass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Growlybass von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.growlybass. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2014 Karoryfer Lecolds. Details und Quelldateien in `samples/growlybass/README.md`.
