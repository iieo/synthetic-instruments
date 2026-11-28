# Okarina (aufgenommen)

Eine aufgenommene Okarina in der üblichen Bauform, gehaltene Töne ohne Vibrato. Fast sinusförmig, mit leisem Anblasgeräusch.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-ocarina/README.md`.

Dateien:

- `instruments/vcsl-ocarina.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-ocarina.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-ocarina/`: aufbereitete Samples, 1,1 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist die übliche Okarina („Ocarina, Typical“) mit gehaltenen Tönen ohne Vibrato. Die kleine Okarina von VCSL bleibt außen vor. Gehalten wird über eine überblendete Schleife.

## Zonen

5 Stützpunkte von A4 (69) bis C6 (84), eine Velocity-Stufe. Spielbar von E4 (64) bis F6 (89), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-ocarina.mjs';

const y = await render({ midi: 77, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,12 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
