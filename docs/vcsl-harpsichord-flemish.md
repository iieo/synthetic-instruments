# Cembalo (flämisch)

Ein Cembalo nach flämischem Vorbild, unteres Manual mit dem 8-Fuß-Register, aus etwas Abstand aufgenommen. Die Kiele reißen die Saiten an, der Ton klingt hell und obertonreich aus.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-harpsichord-flemish/README.md`.

Dateien:

- `instruments/vcsl-harpsichord-flemish.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-harpsichord-flemish.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-harpsichord-flemish/`: aufbereitete Samples, 2,4 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist das untere Register („Low“) aus der entfernten Mikrofonposition, ein Anschlag pro Ton. Ein Cembalo hat keine Anschlagdynamik, die Velocity ändert hier nur die Lautstärke. Jeder Ton klingt frei aus, auch wenn die Taste losgelassen wird.

## Zonen

14 Stützpunkte von Fis1 (30) bis B5 (82), eine Velocity-Stufe. Spielbar von Cis1 (25) bis Dis6 (87), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-harpsichord-flemish.mjs';

const y = await render({ midi: 56, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
