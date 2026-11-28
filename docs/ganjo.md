# Gitarrenbanjo (Ganjo)

`instruments/ganjo.mjs` spielt ein Gitarrenbanjo von SX: ein Banjo mit sechs Saiten, gestimmt wie eine Gitarre.

```js
import { render, meta } from './instruments/ganjo.mjs';
// meta.range: [39,75]
const note = render({ midi: 57, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Aufgenommen, geschnitten und gemappt von itsclipping. Die Töne liegen chromatisch, viele mit mehreren Varianten. Grundlage ist `ganjo.sfz`, jeweils die erste Variante.

## Aufbereitung

10 Stützpunkte von D#2 bis A#4, eine Velocity-Stufe, zusammen 10 Mono-Samples (0,8 MB). Spielbar von D#2 bis D#5; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,2 s. Im Bass sind die Samples auf 1,8 s begrenzt, darüber auf 1,4 s.

Die Zonenkarte steht in `instruments/sampled/maps/ganjo.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs ganjo`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Ganjo von itsclipping, https://github.com/sfzinstruments/ganjo. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/ganjo/README.md`.
