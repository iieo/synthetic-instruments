# Flügel (Kawai)

Ein aufgenommener Kawai-Flügel, mikrofoniert an der Position des Spielers. Weicher und runder als der Steinway, zwei Anschlagstärken.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-kawai-piano/README.md`.

Dateien:

- `instruments/vcsl-kawai-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-kawai-piano.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-kawai-piano/`: aufbereitete Samples, 5,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne aus der Spielerposition in den Anschlagstärken 2 und 4. Der Stützpunktabstand ist bei VCSL unregelmäßig, hier liegen die Zonen etwa vier Halbtöne auseinander. Gekürzt auf 0,9 bis 2,2 Sekunden je nach Lage. Die ältere Aufnahme desselben Flügels, bei VCSL als Legacy markiert, wird nicht verwendet.

## Zonen

19 Stützpunkte von A0 (21) bis C8 (108), 2 Velocity-Stufen. Spielbar von A0 (21) bis C8 (108), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-kawai-piano.mjs';

const y = await render({ midi: 65, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Der Ton klingt höchstens so lange wie das gekürzte Sample, danach folgt ein Ausklang von 0,35 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
