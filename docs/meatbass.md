# Kontrabass (Meatbass)

`instruments/meatbass.mjs` spielt Meatbass, einen Kontrabass im Pizzicato mit zwei Anschlagstärken.

```js
import { render, meta } from './instruments/meatbass.mjs';
// meta.range: [28,65]
const note = render({ midi: 40, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Gezupfte Einzeltöne aus `Samples/pizz/`, die Stufen vl2 und vl4, jeweils der erste Round Robin. Die Auswahl geht nach den Dateinamen, nicht über eine SFZ-Datei.

## Aufbereitung

14 Stützpunkte von A0 bis C4, zwei Velocity-Stufen, zusammen 28 Mono-Samples (5,9 MB). Spielbar von E1 bis F4; dazwischen werden die Stützpunkte umgestimmt. Für E1 liegt D#1 am nächsten, die beiden tiefsten Stützpunkte A0 und C1 kommen deshalb nicht zum Klingen. Die Samples sind auf 2,4 s begrenzt, die Töne klingen frei aus, beim Loslassen in 0,12 s. Die Stufen sind vl2 und vl4.

Die Zonenkarte steht in `instruments/sampled/maps/meatbass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs meatbass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Meatbass von Karoryfer Lecolds (Drogomir Smolken), https://github.com/sfzinstruments/karoryfer.meatbass. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2016 Karoryfer Lecolds. Details und Quelldateien in `samples/meatbass/README.md`.
