# Kontrabass leise gezupft (Sneakybass)

`instruments/sneakybass.mjs` spielt Sneakybass: denselben Rubner-Kontrabass wie `arco-bass`, aber sehr leise mit den Fingern gezupft.

```js
import { render, meta } from './instruments/sneakybass.mjs';
// meta.range: [28,65]
const note = render({ midi: 47, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

D. Smolken hat den Bass für diese Bibliothek so leise gezupft wie beim Üben spät in der Nacht. Es gibt chromatisch jeden Ton von C2 bis C5 in vier Varianten (Round Robin), alle in einer Lautstärke. Grundlage ist `Programs/02-sneakybass_pluck.sfz`.

## Aufbereitung

13 Stützpunkte von C1 bis C4, eine Velocity-Stufe, zusammen 13 Mono-Samples (1,7 MB). Spielbar von E1 bis F4; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,12 s. Die Bibliothek benennt die Töne eine Oktave zu hoch, das Skript korrigiert das nach der gemessenen Tonhöhe. Jedes Sample ist auf 1,5 s begrenzt.

Die Zonenkarte steht in `instruments/sampled/maps/sneakybass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs sneakybass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Sneakybass von Karoryfer Lecolds (Drogomir Smolken), https://github.com/sfzinstruments/karoryfer.sneakybass. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/sneakybass/README.md`.
