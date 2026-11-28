# Vibraphon (aufgenommen)

Ein aufgenommenes Vibraphon mit Metallplatten, lang ausklingend.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-vibraphone/README.md`.

Dateien:

- `instruments/vcsl-vibraphone.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-vibraphone.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-vibraphone/`: aufbereitete Samples, 5,8 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die Schläge mit harten Schlägeln (Ordner „Hard Mallets“) in den Stufen v2 und v3, jeweils der erste Round Robin. Die Töne sind auf höchstens 3 Sekunden gekürzt und blenden dann aus.

## Zonen

11 Stützpunkte von F3 (53) bis E6 (88), 2 Velocity-Stufen. Spielbar von F3 (53) bis F6 (89), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-vibraphone.mjs';

const y = await render({ midi: 65, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
