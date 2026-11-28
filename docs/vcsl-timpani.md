# Pauken (aufgenommen)

Aufgenommene Orchesterpauken. Einzelschläge, die Tonhöhe wird aus den Stützpunkten umgestimmt.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-timpani/README.md`.

Dateien:

- `instruments/vcsl-timpani.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-timpani.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-timpani/`: aufbereitete Samples, 2,6 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind Einzelschläge auf fünf Kessel aus dem Ordner „Timpani 1/Hit“ (Dateien „Timpani1“ bis „Timpani5“), jeweils in den Stufen v3 und v4. Die Dateinamen nennen keine Tonhöhe. `scripts/build-samples.mjs` misst deshalb den Ton jedes Kessels und legt danach den Stützpunkt fest. Die Abweichung vom nächsten Halbton wird in der Zonenkarte gespeichert und beim Abspielen ausgeglichen:

| Kessel | Stützpunkt | Abweichung |
|---|---|---|
| 1 | F#2 (42) | −37,8 Cent |
| 2 | B2 (47) | −20,7 Cent |
| 3 | D3 (50) | −39,7 Cent |
| 4 | C#3 (49) | +5,1 Cent |
| 5 | F#3 (54) | −9,4 Cent |

Die Schläge sind auf 3 Sekunden gekürzt und blenden dann aus.

## Zonen

5 Stützpunkte von F#2 (42) bis F#3 (54), 2 Velocity-Stufen. Spielbar von D2 (38) bis B3 (59), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-timpani.mjs';

const y = await render({ midi: 47, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Schlag klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
