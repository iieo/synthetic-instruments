# Bassblockflöte (barock)

Eine aufgenommene barocke Bassblockflöte in F, gehaltene Töne. Dunkel, mit deutlichem Luftgeräusch.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-recorder-bass/README.md`.

Dateien:

- `instruments/vcsl-recorder-bass.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-recorder-bass.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-recorder-bass/`: aufbereitete Samples, 1,3 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne („Sustain“), alle vier Halbtöne ein Stützpunkt. Die Bassblockflöte klingt laut Messung eine Oktave über den Dateinamen, das Skript korrigiert das. Gehalten wird über eine überblendete Schleife.

## Zonen

6 Stützpunkte von Fis3 (54) bis D5 (74), eine Velocity-Stufe. Spielbar von Dis3 (51) bis G5 (79), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-recorder-bass.mjs';

const y = await render({ midi: 65, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,1 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
