# Pfeifenorgel (leise Register)

Eine große Pfeifenorgel, drittes Manual mit einer leisen Registrierung. Der Ton steht, solange die Taste gehalten wird. Dieselbe Orgel mit allen Registern ist die „Pfeifenorgel (aufgenommen)“ aus VSCO 2.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-pipe-organ/README.md`.

Dateien:

- `instruments/vcsl-pipe-organ.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-pipe-organ.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-pipe-organ/`: aufbereitete Samples, 2,9 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist die leise Registrierung des dritten Manuals (Dateien „NT5_Man3Quiet“), jede kleine Terz ein Stützpunkt. Die Töne laufen über eine überblendete Schleife, solange die Taste gehalten wird. Die laute Registrierung desselben Manuals steckt schon in `vsco-organ` und wird hier nicht noch einmal eingebaut.

## Zonen

21 Stützpunkte von C2 (36) bis C7 (96), eine Velocity-Stufe. Spielbar von C2 (36) bis C7 (96), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-pipe-organ.mjs';

const y = await render({ midi: 66, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,25 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
