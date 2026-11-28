# Marimba (aufgenommen)

Eine aufgenommene Marimba mit Holzplatten und Resonanzröhren. Jeder Ton klingt frei aus.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-marimba/README.md`.

Dateien:

- `instruments/vcsl-marimba.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-marimba.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-marimba/`: aufbereitete Samples, 2,6 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die Einzelschläge „Marimba_hit_Outrigger“ in den Stufen med und loud, jeweils die erste Aufnahme. Die Töne sind unter C4 auf 1,8 Sekunden gekürzt, darüber auf 1,2 Sekunden, und blenden dann aus.

## Zonen

10 Stützpunkte von F2 (41) bis C7 (96), 2 Velocity-Stufen. Spielbar von C2 (36) bis C7 (96), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-marimba.mjs';

const y = await render({ midi: 60, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
