# Kuhglocke

Eine Kuhglocke aus Stahlblech in drei Varianten, Latin, Rock und gedämpft. Der Klang entsteht aus
sieben gedämpften Moden, einem Stockklick und einer leichten Sättigung. Kein Sample.

Datei: `instruments/cowbell.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/cowbell.mjs';
// meta.presets: ['latin', 'rock', 'muted'], meta.range: [55, 84]
render({ midi: 70, velocity: 0.8, preset: 'latin', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 55 bis 84 (G3 bis C6), Standard 70 | Tonhöhe der Grundmode. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Lautstärke, Helligkeit, Sättigung |
| `duration` | 0,08 bis 5 s, Standard 0,9 | Begrenzt nur die Länge des Puffers |
| `preset` | `latin`, `rock`, `muted`, Standard `latin` | Glocke |
| `seed` | Zahl, Standard 1 | Verstimmung und Streuung der Moden |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `latin` zurück. Gleiche Parameter ergeben dieselben
Samples.

Die Länge ist min(max(0,22 s, duration), Länge des Presets · p) mit p = (520 Hz / f₀)^0,32, begrenzt
auf 0,55 bis 1,45. Am Ende wird über 24 ms ausgeblendet. Einen gehaltenen Ton oder eine Dämpfung
gibt es nicht.

## Moden

f₀ wird je Seed um höchstens ±1,2 Cent verstimmt. Die zweite Mode ist die „Plattenmode“ des Presets.

| Mode | Verhältnis | Pegel | Zeitfaktor | s |
| --- | --- | --- | --- | --- |
| 1 | 1 | 1 | 1 | 0,38 % |
| 2 | Platte (1,48 bis 1,56) | 0,72 bis 0,86 | 0,84 | 0,52 % |
| 3 | 2,28 | 0,42 | 0,56 | 0,75 % |
| 4 | 3,16 | 0,34 | 0,42 | 0,95 % |
| 5 | 4,24 | 0,26 | 0,30 | 1,2 % |
| 6 | 5,55 | 0,19 | 0,22 | 1,4 % |
| 7 | 7,08 | 0,13 | 0,15 | 1,6 % |

Ab der zweiten Mode wird die Frequenz um ±0,7 % gestreut. Gewicht nach velocity: Mode 1 voll, Mode 2
0,38 + 0,62 · velocity^1,1, die übrigen 0,07 + 0,93 · velocity^(0,95 + 0,4 k). Zeitkonstante:
Basis · p · Zeitfaktor · (0,9 bis 1,1), mindestens 12 ms. Jede Mode ist ein Paar aus einem Anteil
0,68 und einem Anteil 0,38 auf f · (1 + s · (0,7 bis 1,3)) mit 82 % der Zeitkonstante, über 8 Samples
eingeblendet.

## Anschlag und Sättigung

22 ms Rauschen durch zwei Bandpässe: der Klick bei Klickfrequenz · (0,72 + 0,65 · velocity), Q 2,5,
abklingend mit (2,6 − 1,0 · velocity) ms, und ein metallischer Anteil bei 3,2 · f₀ (1200 bis
6800 Hz, Q 3,4), abklingend mit 7,5 ms, Anteil 0,42. Alles mal 0,3 + 0,9 · velocity.

Danach wird die Summe gesättigt: tanh(x · a) / tanh(a) mit a = 1 + Sättigung · velocity².

## Presets

| Preset | Platte | Pegel Platte | Basis-Zeitkonstante | Länge | Klick | Anteil Klick | Sättigung | Ausgang |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `latin` | 1,50 | 0,78 | 0,19 s | 0,56 s | 3800 Hz | 0,75 | 0,35 | 0,31 |
| `rock` | 1,56 | 0,86 | 0,32 s | 0,82 s | 4400 Hz | 0,88 | 0,60 | 0,28 |
| `muted` | 1,48 | 0,72 | 0,062 s | 0,26 s | 3200 Hz | 0,85 | 0,25 | 0,38 |

## Ausgang

Tiefpass bei 0,45 · Basis + Spanne · velocity^1,7 + 0,5 · f₀ (650 bis 15 800 Hz; Basis und Spanne:
`latin` 1400 und 11 200 Hz, `rock` 1650 und 12 200 Hz, `muted` 1200 und 8500 Hz), Hochpass bei
120 Hz, Pegel 0,03 + 0,97 · velocity^1,55 mal Ausgangsfaktor. Frühe Reflexionen bei 7,1, 14,3, 22,9
und 32,3 ms (Tiefpass 5,2 kHz, Anteil 0,15). Weicher Begrenzer ab 0,78 bis höchstens 0,9,
Einblenden über 6 Samples.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `latin` | −6,1 dBFS | −8,7 dBFS | 0,60 | 0,45 bis 0,77 s | höchstens 19 ms |
| `rock` | −7,1 dBFS | −9,3 dBFS | 0,63 | 0,66 bis 0,90 s | höchstens 4 ms |
| `muted` | −4,4 dBFS | −7,3 dBFS | 0,42 | 0,21 bis 0,36 s | höchstens 1 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 5 · 10⁻⁵.

## Grenzen

* Der Katalog spricht von zwei leicht gegeneinander verschobenen Plattenmoden. Im Code liegen die
  beiden starken Moden bei 1 und 1,48 bis 1,56, also etwa eine Quinte auseinander. Leicht verschoben
  sind nur die Paare innerhalb jeder Mode.
* Die Basis des Tiefpasses geht nur mit 45 % ein, die Presets unterscheiden sich dort also weniger,
  als die Werte in `PRESETS` vermuten lassen.
* Kein Unterschied zwischen Schlag auf die Öffnung und auf den Körper der Glocke, kein Modell des
  Blechs. Die Dämpfung bei `muted` ist nur eine kürzere Abklingzeit.

## Quellen

Der Code nennt keine Quellen.
