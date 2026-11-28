# Konzertharfe

Eine aufgenommene Konzertharfe. Jede Saite klingt nach dem Zupfen frei aus.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-harp/README.md`.

Dateien:

- `instruments/vcsl-harp.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-harp.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-harp/`: aufbereitete Samples, 7,4 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die Anschlagstärken mf und f (Dateien „KSHarp_…_mf1“ und „KSHarp_…_f1“), etwa jede kleine Terz ein Stützpunkt. Die Töne sind je nach Lage gekürzt: unter G3 auf 3 Sekunden, von G3 bis G5 auf 2,2 Sekunden, darüber auf 1,4 Sekunden. Jede Saite klingt frei aus.

## Zonen

21 Stützpunkte von E1 (28) bis F7 (101). Die meisten haben 2 Velocity-Stufen, E1, G1, D7 und F7 nur die Stufe f. Zwischen A2 (45) und E3 (52) liegt kein Stützpunkt. Spielbar von C1 (24) bis G7 (103), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-harp.mjs';

const y = await render({ midi: 60, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
