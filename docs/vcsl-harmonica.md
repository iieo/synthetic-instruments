# Chromatische Mundharmonika

Eine aufgenommene chromatische Mundharmonika (Hohner Super 64), gehaltene Töne ohne Vibrato. Durchschlagende Zungen geben ihr den hellen, schnarrenden Ton.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-harmonica/README.md`.

Dateien:

- `instruments/vcsl-harmonica.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-harmonica.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-harmonica/`: aufbereitete Samples, 2,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die normalen gehaltenen Töne der Hohner Super 64, aufgenommen in C, E und G über vier Oktaven. Akzentuierte Töne und Töne mit Vibrato gibt es bei VCSL auch, sie sind nicht eingebaut. Die Schleife beim C4 passt etwas schlechter als die übrigen (Korrelation 0,71), hörbar höchstens als leichtes Pulsieren.

## Zonen

13 Stützpunkte von C3 (48) bis C7 (96), eine Velocity-Stufe. Spielbar von G3 (55) bis C7 (96), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-harmonica.mjs';

const y = await render({ midi: 76, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,1 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
