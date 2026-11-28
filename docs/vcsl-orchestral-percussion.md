# Orchesterschlagwerk

Aufgenommenes Schlagwerk des Orchesters: große Trommel mit Wirbel, Becken, hängendes Becken mit Wirbel, zwei Gongs, eine Snare mit Seilspannung und zwei Konzerttoms.

Aufgenommen, nicht synthetisiert: Die Samples stammen aus der Versilian Community Sample Library (VCSL) von Versilian Studios, Lizenz CC0-1.0. Herkunft, Lizenz und die Liste der verwendeten Dateien stehen in `samples/vcsl-orchestral-percussion/README.md`.

Dateien:

- `instruments/vcsl-orchestral-percussion.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vcsl-orchestral-percussion.mjs`: Zonenkarte (erzeugt)
- `samples/vcsl-orchestral-percussion/`: aufbereitete Samples, 4,0 MB
- `scripts/sample-defs/vcsl.mjs`: Auswahl der Samples

## Aufnahme

Aus den Ordnern „Bass Drum 1“ und „Bass Drum 2“, „Clash Cymbals 1“, „Suspended Cymbal 2“, „Gong 1“, „Gong 2“, „Snare Drum, Rope Tension“, „Tom 1“ und „Tom 2“. Ein Tamtam gibt es bei VCSL nicht unter diesem Namen, deshalb sind beide Gongs eingebaut. Lange Klänge wie Gong und Becken sind auf 2,6 bis 3,2 Sekunden gekürzt und blenden aus.

## Pads

| Pad | Name | Velocity-Stufen | Round Robins |
|---|---|---|---|
| `orchBassDrum` | Große Trommel | 2 | 2 |
| `orchBassDrumRoll` | Große Trommel Wirbel | 1 | 1 |
| `orchCymbals` | Becken | 2 | 1 |
| `orchCymbalsShort` | Becken kurz | 1 | 2 |
| `orchSuspendedCymbal` | Hängendes Becken | 2 | 1 |
| `orchCymbalRoll` | Beckenwirbel | 1 | 1 |
| `orchGong` | Gong | 2 | 1 |
| `orchGong2` | Gong 2 | 1 | 1 |
| `orchSnare` | Snare (Seilspannung) | 2 | 2 |
| `orchSnareLow` | Snare tief | 1 | 1 |
| `orchSnareRim` | Snare Rand | 1 | 2 |
| `orchTomHigh` | Konzerttom hoch | 2 | 1 |
| `orchTomLow` | Konzerttom tief | 2 | 1 |

## Aufruf

```js
import { render, meta } from './instruments/vcsl-orchestral-percussion.mjs';

const y = await render({ voice: 'orchBassDrum', velocity: 0.8, seed: 1 });
```

`voice` ist einer der Pads aus `meta.voices`, `velocity` (0 bis 1) wählt die Velocity-Stufe und skaliert den Pegel, `seed` wählt den Round Robin. Das Ergebnis ist ein Mono-Signal bei 48 kHz.
