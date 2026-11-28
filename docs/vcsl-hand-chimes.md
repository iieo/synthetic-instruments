# Handglocken (Hand Chimes)

Aufgenommene Hand Chimes, abgestimmte Metallrohre mit Klöppel, die beim Schwingen angeschlagen werden. Weicher und reiner im Ton als Handglocken aus Bronze.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-hand-chimes/README.md`.

Dateien:

- `instruments/vcsl-hand-chimes.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-hand-chimes.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-hand-chimes/`: aufbereitete Samples, 2,1 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist jeweils ein Anschlag pro Ton, jede große Terz ein Stützpunkt. Jeder Ton klingt frei aus.

## Zonen

10 Stützpunkte von C4 (60) bis C7 (96), eine Velocity-Stufe. Spielbar von G3 (55) bis F7 (101), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-hand-chimes.mjs';

const y = await render({ midi: 78, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
