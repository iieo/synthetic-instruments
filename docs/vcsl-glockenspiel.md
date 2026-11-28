# Glockenspiel (aufgenommen)

Ein aufgenommenes Glockenspiel mit Stahlplatten, hell und klar.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-glockenspiel/README.md`.

Dateien:

- `instruments/vcsl-glockenspiel.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-glockenspiel.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-glockenspiel/`: aufbereitete Samples, 1,9 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die Schläge in den Stufen medium und loud, jeweils die erste Aufnahme. Die Stützpunkte liegen abwechselnd auf G und C. Die Töne sind auf höchstens 2 Sekunden gekürzt und blenden dann aus.

## Zonen

6 Stützpunkte von G5 (79) bis C8 (108). Die meisten haben 2 Velocity-Stufen, G7 (103) nur die Stufe medium. Spielbar von G5 (79) bis C8 (108), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-glockenspiel.mjs';

const y = await render({ midi: 84, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
