# Timbales

Zwei flache, hoch gestimmte Trommeln mit offenem Messingkessel, wie im Salsa und Latin Jazz. Ein
Schlag wird aus Fellmoden mit fallender Tonhöhe, festen Moden des Messingkessels und kurzen
gefilterten Rauschimpulsen für Stock und Rand gerechnet. Kein Sample.

Datei: `instruments/timbales.mjs`. Mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Ein
eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/timbales.mjs';
// meta.voices: ['highOpen', 'lowOpen', 'rimshot', 'cascara', 'muffled']
const hit = render({ voice: 'rimshot', velocity: 0.9, seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge | `highOpen` | Trommel und Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke: Pegel, Obertöne, Tonhöhensprung, Helligkeit, Sättigung |
| `seed` | Zahl, wird abgerundet | 1 | Streuung von Moden, Phasen und Rauschen |

Werte außerhalb der Bereiche werden begrenzt. Eine nicht endliche `velocity` und ein unbekannter
Schlag fallen still auf den Standard zurück. Keine Stimmung, keine Haltedauer, die Länge ist je
Schlag fest. Gleicher Seed, gleiche Samples.

## Fell

Sieben Moden mit Verhältnissen der Besselnullstellen (1, 1,593, 2,136, 2,295, 2,653, 2,917, 3,5),
Amplituden von 1 bis 0,14 und Abklingfaktoren von 1 bis 0,19. Wie beim [Surdo](surdo.md) ist jede
Mode ein Paar aus Hauptton (0,66) und leicht höherem Partner (0,38, 0,82-fache Abklingzeit, 0,3 %
bis 1,8 % höher). Ab der zweiten Mode wächst die Amplitude mit 0,18 + 0,82 · velocity^(0,55 + 0,3 k).
Moden über 0,42 · SR fallen weg.

Alle Moden starten um Δ höher und fallen mit einer festen Zeitkonstante von 20 ms auf ihre
Frequenz: f(t) = f_Mode · (1 + Δ · e^(−t / 20 ms)). Sie blenden über 8 Samples ein.

## Messingkessel

Sieben gedämpfte Schwingungen für den dünnwandigen Kessel:

| Frequenz | 685 Hz | 1140 Hz | 1725 Hz | 2480 Hz | 3360 Hz | 4620 Hz | 6150 Hz |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Amplitude | 0,55 | 0,76 | 0,68 | 0,58 | 0,46 | 0,34 | 0,24 |
| Zeitkonstante | 95 ms | 75 ms | 58 ms | 44 ms | 32 ms | 22 ms | 15 ms |

Je Schlag werden Frequenzen und Zeitkonstanten mit einem Faktor skaliert und um ±1 % (Frequenz)
bzw. ±10 % (Zeit) gestreut. Die oberen Moden werden mit der Schlagstärke lauter.

## Schläge

| Schlag | Fell f₀ | τ Fell | Δ | Fellpegel | Kessel: Frequenz, Zeit, Pegel | Anschlag |
| --- | --- | --- | --- | --- | --- | --- |
| `highOpen` | 286 Hz | 0,22 s | 0,14 · v | 1 | ×1,08, ×1,25, 0,28 | Stockspitze |
| `lowOpen` | 214 Hz | 0,27 s | 0,16 · v | 1 | ×0,92, ×1,35, 0,30 | Stockspitze |
| `rimshot` | 298 Hz | 0,20 s | 0,18 · v | 0,85 | ×1,15, ×1,4, 0,62 | Knall am Rand |
| `cascara` | 240 Hz | 0,09 s | 0,02 | 0,14 | ×1, ×0,92, 0,95 | Stock auf dem Kessel |
| `muffled` | 265 Hz | 0,048 s | 0,10 · v | 0,95 | ×1, ×0,42, 0,24 | Stockspitze |

Die Anschläge sind gefiltertes Rauschen mit exponentiellem Abfall:

| Anschlag | Bandpass | Zeitkonstante | Länge | Pegel |
| --- | --- | --- | --- | --- |
| Stockspitze | 2,8 kHz · (0,72 + 0,6 · v) | 2,2 ms | 16 ms | 0,72 · (0,3 + 0,9 · v) |
| Knall am Rand | 3,4 kHz · (0,7 + 0,6 · v) | 3,2 ms | 24 ms | 1,45 · (0,35 + 0,9 · v) |
| Stock auf dem Kessel | 4,2 kHz · (0,72 + 0,55 · v) | 1,8 ms | 15 ms | 1,25 · (0,35 + 0,9 · v) |

Bei der Cáscara schwingt das Fell kaum mit, der Klang kommt fast ganz aus dem Kessel. Die Längen
der Puffer: 0,66 s, 0,76 s, 0,62 s, 0,30 s und 0,24 s in der Reihenfolge der Tabelle.

## Ausgang

Tiefpass bei 1,5 kHz + 11,5 kHz · velocity^1,35 (Cáscara 2,1 kHz + 12,5 kHz, gedämpft
1,1 kHz + 7,6 kHz, insgesamt 1,1 bis 15,5 kHz), Hochpass bei 95 Hz, dann
tanh(x · (1 + 0,38 · velocity²)). Pegel (0,03 + 0,97 · velocity^1,35) mal 0,30 bis 0,44 je Schlag.
Vier frühe Reflexionen bei 6,7, 13,9, 22,1 und 31,9 ms durch einen Tiefpass bei 5,6 kHz kommen mit
0,15 dazu. Weiche Begrenzung ab 0,78, Einblendung über 6 Samples, Kosinus-Ausblendung über 25 ms.

## Messwerte

Jeder Schlag, velocity 0,3 und 1, Seeds 1 bis 3:

| Schlag | lautester Fall bei velocity 1 | bei velocity 0,3 | größter Sprung / Spitze |
| --- | --- | --- | --- |
| `highOpen` | −9,0 dBFS | −23,1 dBFS | 0,33 |
| `lowOpen` | −9,6 dBFS | −23,8 dBFS | 0,32 |
| `rimshot` | −10,2 dBFS | −24,3 dBFS | 0,77 |
| `cascara` | −8,6 dBFS | −23,4 dBFS | 0,96 |
| `muffled` | −7,1 dBFS | −21,6 dBFS | 0,32 |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 10⁻³ der Spitze.
Rechenzeit je Schlag höchstens etwa 45 ms.

## Grenzen

* Feste Sinusmoden, keine Fellsimulation. Fell und Kessel schwingen getrennt, ihre Kopplung fehlt.
* Der Rimshot liegt mit 298 Hz zwischen den beiden Trommeln, er gehört zu keiner von ihnen.
* Keine Stimmung, kein Cowbell oder Becken, die am Ständer oft dazugehören.
* Die Pegel liegen bei velocity 1 nur bei −7 bis −10 dBFS, deutlich leiser als bei vielen anderen
  Instrumenten des Katalogs.

## Quellen

Im Code sind keine Quellen angegeben.
