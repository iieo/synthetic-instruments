# Volksharfe

Eine aufgenommene kleine Harfe ohne Pedale, wie man sie aus der Volksmusik kennt. Heller und kürzer im Ausklang als die Konzertharfe.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-folk-harp/README.md`.

Dateien:

- `instruments/vcsl-folk-harp.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-folk-harp.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-folk-harp/`: aufbereitete Samples, 2,1 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist die lautere der beiden Anschlagstärken, jede große Terz ein Stützpunkt. Die Töne sind je nach Lage auf 1 bis 1,8 Sekunden gekürzt. Jede Saite klingt frei aus.

## Zonen

15 Stützpunkte von C2 (36) bis Gis6 (92), eine Velocity-Stufe. Spielbar von C2 (36) bis C7 (96), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-folk-harp.mjs';

const y = await render({ midi: 66, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
