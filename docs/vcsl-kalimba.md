# Kalimba (Kenia)

Ein Lamellophon aus Kenia mit 15 Metallzungen, mit den Daumen gezupft. Weich und rund im Ton, mit kurzem Ausklang.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-kalimba/README.md`.

Dateien:

- `instruments/vcsl-kalimba.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-kalimba.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-kalimba/`: aufbereitete Samples, 1,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die normal gezupften Zungen. Die Kalimba ist nicht gleichstufig gestimmt, jede Zone wird mit ihrer gemessenen Abweichung auf die Taste korrigiert. Die beiden höchsten Zungen (k1 und k15) klingen nicht auf dem Ton ihres Namens und sind weggelassen. VCSL hat auch eine Kalimba aus Tansania, deren Benennung aber für viele Zungen nicht zur gemessenen Tonhöhe passt.

## Zonen

9 Stützpunkte von H3 (59) bis Fis5 (78), eine Velocity-Stufe. Spielbar von Fis3 (54) bis H5 (83), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-kalimba.mjs';

const y = await render({ midi: 69, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
