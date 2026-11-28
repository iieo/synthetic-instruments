# Saxello

Ein aufgenommenes Saxello, ein Sopransaxophon mit gebogenem Hals und schräg gestelltem Schallbecher. Gehaltene Töne ohne Vibrato, weicher als ein gerades Sopran.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-saxello/README.md`.

Dateien:

- `instruments/vcsl-saxello.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-saxello.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-saxello/`: aufbereitete Samples, 1,5 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gehaltenen Töne ohne Vibrato in Anschlagstärke 3, etwa jede große Terz ein Stützpunkt. Gehalten wird über eine überblendete Schleife.

## Zonen

8 Stützpunkte von B3 (58) bis E6 (88), eine Velocity-Stufe. Spielbar von Gis3 (56) bis G6 (91), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-saxello.mjs';

const y = await render({ midi: 74, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,12 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
