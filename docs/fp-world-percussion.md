# Weltpercussion (FreePats)

Aufgenommene Handpercussion: Cajón, Bongos, Congas, Darbuka, Eiershaker, Tamburin, Maracas, Kastagnetten, Claves und Klatschen. Bis zu drei Schläge pro Pad wechseln sich ab.

Aufgenommenes Instrument aus „FreePats World Percussion“ von Xavimart, Gonzalo und Roberto (FreePats), Claves und Conga aus der VCSL von Versilian Studios, CC0 1.0. Keine Synthese im Code: Der Player spielt die Samples der Pads ab.

Dateien:

- `instruments/fp-world-percussion.mjs`: das Instrument
- `instruments/sampled/maps/fp-world-percussion.mjs`: Zonenkarte, erzeugt von `scripts/build-samples.mjs`
- `samples/fp-world-percussion/`: die Samples, dazu README (Quelle, Quelldateien) und LICENSE
- `scripts/sample-defs/freepats.mjs`: welche Samples gewählt werden

## Aufruf

```js
import { render, meta } from './instruments/fp-world-percussion.mjs';

const y = await render({ voice: 'cajonBass', velocity: 0.8, seed: 1 });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `voice` | siehe unten | `'cajonBass'` | Pad |
| `velocity` | 0 bis 1 | 0,8 | Anschlagstärke, wählt auch die Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | wählt unter den abwechselnden Anschlägen |

Ergebnis: Promise auf ein `Float32Array`, Mono, 48 kHz. Ein unbekannter Pad oder eine nicht endliche Zahl wirft einen Fehler.

## Pads

| Pad | Name | Velocity-Stufen | Anschläge pro Stufe |
|---|---|---|---|
| `cajonBass` | Cajón Bass | 1 | 3 |
| `cajonTone` | Cajón Ton | 1 | 3 |
| `cajonSlap` | Cajón Slap | 1 | 2 |
| `bongoHigh` | Bongo hoch | 1 | 3 |
| `bongoLow` | Bongo tief | 2 | 3 |
| `bongoMuted` | Bongo gedämpft | 1 | 3 |
| `eggShaker` | Eiershaker | 1 | 3 |
| `eggShakerFast` | Eiershaker schnell | 1 | 3 |
| `tambourine` | Tamburin | 1 | 3 |
| `clap` | Clap | 1 | 3 |
| `claves` | Claves | 1 | 3 |
| `castanets` | Kastagnetten | 1 | 3 |
| `conga` | Conga | 1 | 3 |
| `congaHigh` | Conga hoch | 1 | 3 |
| `congaLow` | Conga tief | 1 | 3 |
| `congaMuted` | Conga gedämpft | 1 | 3 |
| `maracas` | Maracas | 1 | 3 |
| `darbukaDoom` | Darbuka Doum | 1 | 3 |
| `darbukaTak` | Darbuka Tak | 1 | 3 |
| `darbukaPa` | Darbuka Pa | 1 | 3 |

Quelle der Pads sind die Tasten der SFZ-Datei. Pro Pad sind bis zu zwei Velocity-Stufen übernommen, die meisten Tasten haben nur eine, und bis zu drei abwechselnde Anschläge.

## Herkunft

- Bibliothek: FreePats World Percussion, http://freepats.zenvoid.org/Percussion/world-and-rare-percussion.html
- Urheber: Xavimart, Gonzalo und Roberto (FreePats), Claves und Conga aus der VCSL von Versilian Studios
- Repository: https://github.com/freepats/world-percussion
- Auswahl: `WorldPercussion 20200905.sfz`
- Lizenz: CC0 1.0 (gemeinfrei), Namensnennung freiwillig. `build-samples.mjs` prüft die Lizenz vor jedem Download.

## Aufbereitung

62 Samples, zusammen 2,22 MB.
