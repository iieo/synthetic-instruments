# FM-Piano (TX81Z)

Ein FM-Klavierklang, direkt aus einem Yamaha TX81Z aufgenommen. Glockiger Anschlag mit metallischem Kern, wie die digitalen E-Pianos der späten Achtziger.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-fm-piano/README.md`.

Dateien:

- `instruments/vcsl-fm-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-fm-piano.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-fm-piano/`: aufbereitete Samples, 2,2 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Ein Klang des Yamaha TX81Z, den Versilian mit dem TX81Z Programmer erstellt und aus der Hardware gesampelt hat. Genommen ist die lauteste der drei Anschlagstärken, alle vier Halbtöne ein Stützpunkt. Die Velocity ändert die Lautstärke, nicht die Klangfarbe.

## Zonen

19 Stützpunkte von C1 (24) bis C7 (96), eine Velocity-Stufe. Spielbar von C1 (24) bis F7 (101), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-fm-piano.mjs';

const y = await render({ midi: 63, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Der Ton klingt höchstens so lange wie das gekürzte Sample, danach folgt ein Ausklang von 0,3 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
