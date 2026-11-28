# Cembalo (italienisch)

Ein Cembalo nach italienischer Bauart mit einem Register. Leichter gebaut als das flämische, der Anschlag ist kürzer und trockener.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-harpsichord-italian/README.md`.

Dateien:

- `instruments/vcsl-harpsichord-italian.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-harpsichord-italian.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-harpsichord-italian/`: aufbereitete Samples, 2,7 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist das erste Register („stop1“), ein Anschlag pro Ton. Wie beim flämischen Cembalo ändert die Velocity nur die Lautstärke, und jeder Ton klingt frei aus.

## Zonen

16 Stützpunkte von Fis1 (30) bis B5 (82), eine Velocity-Stufe. Spielbar von F1 (29) bis Dis6 (87), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-harpsichord-italian.mjs';

const y = await render({ midi: 58, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
