# Tenorblockflöte (barock)

Eine aufgenommene barocke Tenorblockflöte in C, gehaltene Töne ohne Vibrato. Weich und rund in der Mittellage.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-recorder-tenor/README.md`.

Dateien:

- `instruments/vcsl-recorder-tenor.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-recorder-tenor.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-recorder-tenor/`: aufbereitete Samples, 1,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne ohne Vibrato („Sustain“), alle vier Halbtöne ein Stützpunkt. Die Oktave der Dateinamen ist aus der gemessenen Tonhöhe korrigiert. Gehalten wird über eine überblendete Schleife.

## Zonen

7 Stützpunkte von C4 (60) bis C6 (84), eine Velocity-Stufe. Spielbar von B3 (58) bis D6 (86), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-recorder-tenor.mjs';

const y = await render({ midi: 72, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,1 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
