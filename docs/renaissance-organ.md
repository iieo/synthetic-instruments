# Renaissance-Orgel

Eine kleine Orgel im Renaissance-Stil, aufgenommen mit einem 8-Fuß-Register. Der Ton steht, solange die Taste gehalten wird.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/renaissance-organ/README.md`.

Dateien:

- `instruments/renaissance-organ.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/renaissance-organ.mjs`: Zonenkarte (erzeugt)
- `samples/renaissance-organ/`: aufbereitete Samples, 3,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen ist das 8-Fuß-Register (Ordner „8'“, Dateien „RenOrgan_8foot_Room“), jede große Terz ein Stützpunkt. Jeder Ton ist auf 2,4 Sekunden gekürzt und läuft über eine überblendete Schleife, solange die Taste gehalten wird.

## Zonen

14 Stützpunkte von C2 (36) bis E6 (88), eine Velocity-Stufe. Spielbar von C2 (36) bis C6 (84), Töne zwischen den Stützpunkten werden umgestimmt. Der oberste Stützpunkt E6 liegt über dem spielbaren Umfang und kommt nicht zum Klingen.

## Aufruf

```js
import { render, meta } from './instruments/renaissance-organ.mjs';

const y = await render({ midi: 60, velocity: 0.8, duration: 1, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) skaliert den Pegel, `duration` ist die gehaltene Dauer in Sekunden. Solange der Ton gehalten wird, läuft die Schleife, danach folgt ein Ausklang von 0,12 s. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
