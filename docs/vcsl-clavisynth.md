# Clavisynth (TX81Z)

Ein FM-Klang des Yamaha TX81Z, der ein Clavinet nachahmt: kurzer, nasaler Zupfton, der schnell ausklingt.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-clavisynth/README.md`.

Dateien:

- `instruments/vcsl-clavisynth.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-clavisynth.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-clavisynth/`: aufbereitete Samples, 1,6 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Ein Klang des Yamaha TX81Z, den Versilian erstellt und gesampelt hat. Laut einer Notiz bei VCSL liegt der Klang eine Oktave über der üblichen Lage. Die Tonhöhe ist hier gemessen, jede Taste klingt auf ihrem Ton. Genommen ist die lauteste Anschlagstärke. Jeder Ton klingt frei aus.

## Zonen

19 Stützpunkte von C2 (36) bis C8 (108), eine Velocity-Stufe. Spielbar von G1 (31) bis F7 (101), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-clavisynth.mjs';

const y = await render({ midi: 66, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
