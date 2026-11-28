# E-Gitarre Flatwound (Emily)

`instruments/emily-guitar.mjs` spielt Emilyguitar, eine Epiphone-E-Gitarre mit Flatwound-Saiten.

```js
import { render, meta } from './instruments/emily-guitar.mjs';
// meta.range: [37,86]
const note = render({ midi: 62, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Normale Stimmung, d'Addario-Chromes-Saiten der Stärke 11, direkt aufgenommen mit beiden Tonabnehmern und allen Reglern auf zehn. Vier Lautstärken mit drei Varianten. Grundlage ist `emily_clean.sfz` ohne die Abdämpfgeräusche beim Loslassen.

## Aufbereitung

15 Stützpunkte von C#2 bis C6, zwei Velocity-Stufen, zusammen 30 Mono-Samples (3,0 MB). Spielbar von C#2 bis D6; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,15 s. Die Stufen sind mp und f.

Die Zonenkarte steht in `instruments/sampled/maps/emily-guitar.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs emily-guitar`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Emilyguitar von Karoryfer Lecolds (D. Smolken), https://github.com/sfzinstruments/karoryfer.emilyguitar. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2014 Karoryfer Lecolds. Details und Quelldateien in `samples/emily-guitar/README.md`.
