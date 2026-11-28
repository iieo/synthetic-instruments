# Strumstick

Ein Strumstick, eine kleine Zupflaute mit drei Saiten und diatonischen Bünden, mit den Fingern gezupft. Aufgenommen sind die mittlere und die Melodiesaite, der Ton ist hell und kurz.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-strumstick/README.md`.

Dateien:

- `instruments/vcsl-strumstick.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-strumstick.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-strumstick/`: aufbereitete Samples, 1,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die mit den Fingern gezupften Töne der mittleren und der Melodiesaite in Anschlagstärke 2. Die Töne der tiefen Saite liegen in den Dateinamen eine Oktave falsch und sind weggelassen. Die Bünde sind diatonisch in D-Dur, die fehlenden Halbtöne werden umgestimmt.

## Zonen

11 Stützpunkte von A3 (57) bis A5 (81), eine Velocity-Stufe. Spielbar von E3 (52) bis D6 (86), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-strumstick.mjs';

const y = await render({ midi: 69, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
