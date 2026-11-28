# Tenorsaxophon

Ein aufgenommenes Tenorsaxophon, kräftig angeblasene gehaltene Töne ohne Vibrato. Voll und rauchig in der Tiefe, hell in der Höhe.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-tenor-sax/README.md`.

Dateien:

- `instruments/vcsl-tenor-sax.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-tenor-sax.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-tenor-sax/`: aufbereitete Samples, 2,1 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne ohne Vibrato in der lauteren der beiden Stufen, jede große Terz ein Stützpunkt. Gehalten wird über eine überblendete Schleife.

## Zonen

12 Stützpunkte von Gis2 (44) bis E6 (88), eine Velocity-Stufe. Spielbar von Gis2 (44) bis F5 (77), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-tenor-sax.mjs';

const y = await render({ midi: 61, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,12 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
