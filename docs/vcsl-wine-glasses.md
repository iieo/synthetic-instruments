# Weingläser

Vier gestimmte Weingläser, deren Rand mit dem nassen Finger langsam gerieben wird. Ein schwebender, reiner Ton, der steht, solange die Taste gehalten wird. Nur vier Stützpunkte, deshalb ein kleiner Tonumfang.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-wine-glasses/README.md`.

Dateien:

- `instruments/vcsl-wine-glasses.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-wine-glasses.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-wine-glasses/`: aufbereitete Samples, 1,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die langsam geriebenen Töne der vier Gläser. Weil es nur vier Stützpunkte gibt, reicht der Umfang von einer Quarte unter dem tiefsten bis eine Quarte über dem höchsten Glas. Gehalten wird über eine überblendete Schleife.

## Zonen

4 Stützpunkte von Dis5 (75) bis D6 (86), eine Velocity-Stufe. Spielbar von B4 (70) bis G6 (91), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-wine-glasses.mjs';

const y = await render({ midi: 81, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,6 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
