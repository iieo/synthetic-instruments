# Sopranblockflöte (barock)

Eine aufgenommene barocke Sopranblockflöte, gehaltene Töne ohne Vibrato. Hell und etwas hauchig.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-recorder-soprano/README.md`.

Dateien:

- `instruments/vcsl-recorder-soprano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-recorder-soprano.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-recorder-soprano/`: aufbereitete Samples, 1,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne ohne Vibrato („Sustain“), alle vier Halbtöne ein Stützpunkt. Die Dateinamen von VCSL liegen eine Oktave unter dem klingenden Ton, das Skript korrigiert das aus der gemessenen Tonhöhe. Gehalten wird über eine überblendete Schleife.

## Zonen

7 Stützpunkte von C5 (72) bis B6 (94), eine Velocity-Stufe. Spielbar von B4 (70) bis D7 (98), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-recorder-soprano.mjs';

const y = await render({ midi: 84, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,1 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
