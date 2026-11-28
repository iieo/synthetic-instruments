# Klavier (Yamaha-Upright)

Ein aufgenommenes Yamaha-Klavier, ein Upright. Die Aufnahme ist eine überarbeitete Fassung von „Upright No. 1“ aus VSCO 2, gesampelt im Abstand von Quarten und Quinten.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-upright-piano/README.md`.

Dateien:

- `instruments/vcsl-upright-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-upright-piano.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-upright-piano/`: aufbereitete Samples, 2,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

VCSL hat das Klavier in C und G aufgenommen, also abwechselnd im Abstand von Quinte und Quarte. Genommen sind Anschlagstärke 1 und 3. Die tiefste Saite (C in den Dateinamen) fehlt: in ihr überwiegt ein Oberton, die Tonhöhe lässt sich nicht verlässlich zuordnen. Deshalb beginnt der Umfang bei D1.

## Zonen

12 Stützpunkte von G1 (31) bis C7 (96), 2 Velocity-Stufen. Spielbar von D1 (26) bis F7 (101), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-upright-piano.mjs';

const y = await render({ midi: 64, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Der Ton klingt höchstens so lange wie das gekürzte Sample, danach folgt ein Ausklang von 0,3 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
