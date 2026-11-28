# Bodhrán

Eine irische Rahmentrommel mit Ziegenfell, gespielt mit dem Tipper. Fünf feste Schläge: offen, Bass,
Bend aufwärts, ein Wirbel aus vier Schlägen und ein Schlag auf den Rahmen. Das Fell ist eine Summe
von sieben Membranmoden mit gleitender Tonhöhe. Kein Sample.

Datei: `instruments/bodhran.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/bodhran.mjs';
// meta.voices: ['open', 'bass', 'bendUp', 'tipperRoll', 'rim']
render({ voice: 'bendUp', velocity: 0.8, seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `voice` | `open`, `bass`, `bendUp`, `tipperRoll`, `rim`, Standard `open` | Schlag |
| `velocity` | 0,02 bis 1, Standard 0,8 | Schlagstärke: Pegel, Helligkeit, Tonhöhensprung beim Aufprall |
| `seed` | Zahl, Standard 1 | Stimmung, Streuung der Moden, Rauschen |

Es gibt weder `midi` noch `duration` noch `preset`. Tonhöhe und Länge legt der Schlag fest. Ein
unbekannter Schlag fällt still auf `open` zurück, ein nicht endliches velocity auf 0,8. Gleiche
Parameter ergeben dieselben Samples.

## Fell

Die Moden stehen im Code als Verhältnisse einer Membran nach Bessel:

| Mode | Verhältnis | Pegel | Zeitfaktor | s |
| --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 1 | 0,45 % |
| 2 | 1,593 | 0,48 | 0,62 | 0,65 % |
| 3 | 2,136 | 0,34 | 0,44 | 0,8 % |
| 4 | 2,295 | 0,24 | 0,36 | 0,9 % |
| 5 | 2,653 | 0,18 | 0,26 | 1,1 % |
| 6 | 2,917 | 0,13 | 0,20 | 1,3 % |
| 7 | 3,55 | 0,09 | 0,15 | 1,5 % |

Ab Mode 2 werden die Verhältnisse um ±0,8 % gestreut und mit 0,18 + 0,82 · v^(0,55 + 0,32 k)
gewichtet (v = velocity des Schlags). Jede Mode ist ein Paar, Anteil 0,67 und 0,37, das zweite um
s · (0,7 bis 1,3) höher mit 82 % der Abklingzeit. Abklingzeit: Basis · Zeitfaktor · (0,9 bis 1,1),
mindestens 14 ms. Ein Schlag wird höchstens 5,8 Basis-Zeitkonstanten lang gerechnet.

Die Tonhöhe jeder Mode gleitet vom Start- zum Endwert: f = f_Start + (f_End − f_Start) · (1 −
e^(−t / τ_Hand)). Das ist die Hand hinter dem Fell. Beim Aufprall ist das Fell zusätzlich um
16 % · v gespannter, das klingt mit 28 ms ab.

## Anschlag

24 ms Rauschen durch zwei Bandpässe: Fell bei 950 Hz + 1150 Hz · v (Q 2, abklingend mit 4,5 ms,
Anteil 0,56) und Holz bei 2400 Hz + 1200 Hz · v (Q 2,6, 1,8 ms, Anteil 0,38), alles mal
0,32 + 0,88 · v.

## Schläge

| Schlag | Tonhöhe | τ_Hand | Basis-Abklingzeit | Länge | Tiefpass (Basis + Spanne) |
| --- | --- | --- | --- | --- | --- |
| `open` | 110 Hz, gleitet 4 % hinauf (etwa 0,7 Halbtöne) | 0,14 s | 0,24 s | 0,72 s | 480 + 4200 Hz |
| `bass` | 76 Hz, gleitet 2 % hinab | 0,22 s | 0,36 s | 0,90 s | 320 + 2800 Hz |
| `bendUp` | 88 Hz, gleitet 5,6 Halbtöne hinauf | 0,14 s | 0,29 s | 0,82 s | 520 + 4800 Hz |
| `tipperRoll` | vier Schläge, siehe unten | 0,08 s | 0,10 bis 0,24 s | 0,76 s | 480 + 4200 Hz |
| `rim` | schwacher Fellanteil 118 → 120 Hz plus Rahmenmoden | 0,1 s | 0,08 s | 0,28 s | 1500 + 9200 Hz |

Die Starttonhöhe wird je Seed um ±0,75 % gestreut (nicht beim Wirbel und beim Rahmen).

`tipperRoll` spielt vier Schläge im Abstand (44 − 6 · velocity) ms mit kleiner Streuung, je auf
112, 126, 118 und 102 Hz, jeder gleitet 5 % hinauf. Die ersten drei haben die Stärke 0,64 bis 0,78
und die Basis 0,10 bis 0,12 s, der letzte ist voll und klingt mit der Basis 0,24 s am längsten.

`rim` mischt einen leisen Fellschlag (Stärke 0,2, velocity halbiert) mit fünf Rahmenmoden bei 540,
980, 1620, 2540 und 3780 Hz (Abklingzeiten 45 bis 14 ms) und einem 14 ms langen Klick bei
2600 Hz + 1600 Hz · velocity.

## Ausgang

Tiefpass bei Basis + Spanne · velocity^1,35 (320 bis 14 500 Hz), Hochpass bei 38 Hz, dann
tanh(x · (1 + 0,35 · velocity²)), Pegel 0,03 + 0,97 · velocity^1,42 mal 0,42 (`bass` 0,43,
`tipperRoll` 0,38, `rim` 0,46). Frühe Reflexionen bei 7,9, 15,9, 25,3 und 36,7 ms (Tiefpass 3,4 kHz,
Anteil 0,16). Weicher Begrenzer ab 0,78 bis höchstens 0,9, Einblenden über 10 Samples, Ausblenden
über 28 ms.

## Messwerte

Velocity 0,3 und 1, Seeds 1 und 2. Rechenzeit je Schlag auf dem Entwicklungsrechner.

| Schlag | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `open` | −7,0 dBFS | −7,5 dBFS | 0,21 | höchstens 38 ms |
| `bass` | −7,7 dBFS | −7,7 dBFS | 0,13 | höchstens 30 ms |
| `bendUp` | −8,1 dBFS | −9,4 dBFS | 0,16 | höchstens 22 ms |
| `tipperRoll` | −8,1 dBFS | −8,4 dBFS | 0,16 | höchstens 67 ms |
| `rim` | −6,6 dBFS | −6,8 dBFS | 0,65 | höchstens 11 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 10⁻³.

## Grenzen

* Der Katalog beschreibt ein fließendes Beugen zwischen Bass und hohem Ton. Im Code gibt es nur die
  festen Gleitwege der fünf Schläge, steuerbar ist die Hand nicht.
* Die Trommel lässt sich nicht stimmen, jeder Schlag hat seine feste Tonhöhe.
* Die Moden gleiten alle mit demselben Faktor, eine echte Membran unter Handdruck verschiebt sie
  ungleich.
* Die Länge ist fest, ein Abdämpfen gibt es nicht.

## Quellen

Der Code nennt keine Quellen. Die Modenverhältnisse sind im Kommentar als Verhältnisse einer Membran
nach Bessel bezeichnet.
