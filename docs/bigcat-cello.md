# Solo-Cello (bigcat)

`instruments/bigcat-cello.mjs` spielt ein Solo-Cello, gespielt von Kamila Borowiak, aus Karoryfer x bigcat cello.

```js
import { render, meta } from './instruments/bigcat-cello.mjs';
// meta.range: [36,84]
const note = render({ midi: 60, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Gehaltene Töne im Abstand einer kleinen Terz in vier Lautstärken, jeweils Auf- und Abstrich. Grundlage ist `Programs/01- Bowed (velocity layer).sfz`, nur der Ordner `Samples/sus`.

## Aufbereitung

16 Stützpunkte von C2 bis C6, zwei Velocity-Stufen, zusammen 32 Mono-Samples (3,1 MB). Spielbar von C2 bis C6; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,2 s aus. Die Stufen sind mp und f. Die Bibliothek benennt die Töne eine Oktave zu tief, das wird korrigiert. Das Cello spielt mit Vibrato, deshalb passen die Schleifen nicht überall gleich gut: bei einigen lauten Tönen (A4, Fis3, C4, A5) ist die Überblendung hörbar.

Die Zonenkarte steht in `instruments/sampled/maps/bigcat-cello.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs bigcat-cello`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer x bigcat cello von Karoryfer Lecolds und bigcat instruments (Cello: Kamila Borowiak), https://github.com/sfzinstruments/karoryfer-bigcat.cello. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2016 Karoryfer Lecolds and bigcat instruments. Details und Quelldateien in `samples/bigcat-cello/README.md`.
