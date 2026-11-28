# Mbira dzaVadzimu

Eine Mbira dzaVadzimu aus Simbabwe in Nyamaropa-Stimmung mit tiefem H und 24 Zungen. Das Instrument der Shona, das bei Zeremonien gespielt wird, klingt dunkler als die Kalimba.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-mbira/README.md`.

Dateien:

- `instruments/vcsl-mbira.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-mbira.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-mbira/`: aufbereitete Samples, 2,1 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Genommen sind die gezupften Zungen, je Zunge eine Aufnahme. Die Mbira ist nicht gleichstufig gestimmt, jede Zone wird mit ihrer gemessenen Abweichung auf die Taste korrigiert. Drei Zungen fehlen: Zunge 24 klingt zwei Oktaven neben ihrem Namen, die Zungen 14 und 23 lagen nach dem Umstimmen einen Halbton daneben.

## Zonen

13 Stützpunkte von Dis3 (51) bis Gis5 (80), eine Velocity-Stufe. Spielbar von B2 (46) bis Cis6 (85), Töne zwischen den Stützpunkten werden umgestimmt.

## Aufruf

```js
import { render, meta } from './instruments/vcsl-mbira.mjs';

const y = await render({ midi: 66, velocity: 0.8, seed: 1 });
```

`midi` wird auf `meta.range` begrenzt, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel. Jeder Ton klingt frei aus, eine Dauer gibt es nicht. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
