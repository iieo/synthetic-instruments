# Flexaton und Singende Säge

Ein biegsames Federstahlblech mit gleitender Tonhöhe, in drei Spielweisen: als Flexaton, bei dem
zwei Holzkugeln das Blech in schneller Folge anschlagen, als gestrichene Singende Säge und als
Flexaton mit weitem Schwanken der Tonhöhe. Gerechnet aus wenigen Blechmoden als Sinuspaaren, ohne
Sample.

Datei: `instruments/flexatone.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/`
gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/flexatone.mjs';
// meta.presets: ['flexatone', 'saw', 'wobble'], meta.range: [60, 96]
render({ midi: 78, velocity: 0.8, duration: 1.2, preset: 'saw', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 60 bis 96 (C4 bis C7), Standard 78 | Zieltonhöhe. Wird nicht gerundet, Zwischenwerte ergeben Zwischentöne |
| `velocity` | 0,02 bis 1, Standard 0,8 | Lautstärke, Helligkeit und beim Flexaton die Schlagfolge der Kugeln |
| `duration` | 0,2 bis 6 s, Standard 1,2 | Spieldauer. Danach klingt das Blech noch 0,45 s nach (Säge 0,38 s) |
| `preset` | `flexatone`, `saw`, `wobble`, Standard `flexatone` | Spielweise |
| `seed` | Zahl, Standard 1 | Verstimmung, Phasen, Vibratotempo, Zeitpunkte der Kugelschläge |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Ein nicht endlicher Wert wird durch den
Standard ersetzt, ein unbekanntes Preset fällt still auf `flexatone` zurück. Fehler wirft die
Funktion nicht. Gleiche Parameter ergeben dieselben Samples.

## Blechmoden

Der Grundton f₀ wird je Seed um höchstens ±1,1 Cent verstimmt. Jede Mode ist ein Paar aus zwei Sinus,
das zweite um den Faktor (1 + s) höher. Daraus entsteht eine langsame Schwebung.

| Mode | Flexaton und Wobble: Verhältnis, Pegel, s | Säge: Verhältnis, Pegel, s |
| --- | --- | --- |
| 1 | 1,00 / 1,00 / 0,35 % | 1,00 / 1,00 / 0,20 % |
| 2 | 2,18 / 0,42 / 0,55 % | 2,00 / 0,28 / 0,30 % |
| 3 | 3,56 / 0,28 / 0,75 % | 3,01 / 0,16 / 0,45 % |
| 4 | 5,14 / 0,19 / 1,0 % | 4,12 / 0,09 / 0,60 % |
| 5 | 6,82 / 0,12 / 1,3 % | 5,35 / 0,05 / 0,80 % |

Beim Flexaton sind die Verhältnisse unharmonisch, bei der Säge fast harmonisch. Moden über 0,43 · fs
fallen weg.

## Kugelschläge (Flexaton, Wobble)

Die Schläge werden vorab verteilt, mit einer Rate von 17 Hz + 4,5 Hz · velocity (Wobble 14,5 Hz +
3,5 Hz · velocity) und einer Streuung des Abstands von ±12 %. Der erste Schlag hat die Stärke 1, alle
weiteren 0,62 bis 1. Jeder Schlag erhöht die Hüllkurve jeder Mode (Obergrenze 1,4), höhere Moden
umso mehr, je größer velocity ist. Zwischen den Schlägen fällt jede Mode mit der Zeitkonstante
0,24 s / (1 + 0,55 k), nach dem Ende der Spieldauer mit drei Vierteln davon. Dazu kommt ein Klick
aus bandpassgefiltertem Rauschen bei 3600 Hz + 2200 Hz · velocity (Q 2,8), der in 2,4 ms abklingt.
Die Schläge enden 20 ms vor dem Ende der Spieldauer.

## Tonhöhe

| Preset | Gleiten | Vibrato |
| --- | --- | --- |
| `flexatone` | von −1,8 Halbtönen, Zeitkonstante 0,12 s | ±0,32 Halbtöne, 6,8 bis 8 Hz, in 0,25 s eingeblendet |
| `saw` | von −1,4 Halbtönen, Zeitkonstante 0,16 s | 5,6 bis 6,4 Hz, Tiefe wächst in 0,35 s von 0,28 auf 0,52 Halbtöne |
| `wobble` | 2,1 Halbtöne · sin(2π · 2,1 Hz · t) · e^(−0,45 t) | ±0,55 Halbtöne, 4,2 bis 4,8 Hz |

## Singende Säge

Statt Schlägen eine Hüllkurve: Einschwingen über 75 ms (Form u^0,8), Ausklingen nach der Spieldauer
mit der Zeitkonstante 0,14 s, dazu ein Amplitudenvibrato von ±14 % im Takt des Tonhöhenvibratos.
Höhere Moden werden mit 0,1 + 0,9 · velocity^(0,75 + 0,45 k) gewichtet. Den Bogen deutet ein
Rauschen an, gefiltert bei 2,4 · f₀ (1400 bis 6800 Hz, Q 2,2), Pegel 0,07 + 0,16 · velocity.

## Ausgang

Nach dem Ende der Spieldauer blendet zusätzlich ein Faktor mit der Zeitkonstante 0,22 s aus. Danach
folgen ein Tiefpass bei 1200 Hz + 10 800 Hz · velocity^1,45 + 0,95 · f₀ (höchstens 15,8 kHz), ein
Hochpass bei 140 Hz, der Pegel 0,03 + 0,97 · velocity^1,55 und ein fester Faktor (0,21, Säge 0,28).
Vier frühe Reflexionen bei 8,1, 16,3, 25,7 und 37,3 ms (Tiefpass 5,4 kHz, Anteil 0,18) geben etwas
Raum. Ein weicher Begrenzer setzt bei 0,78 ein und geht nicht über 0,9. Am Anfang wird über 12
Samples eingeblendet, am Ende über 30 ms mit einem Kosinus ausgeblendet.

## Messwerte

Gemessen über jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer.
Die Rechenzeit gilt für einen Ton von 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `flexatone` | −5,5 dBFS | −7,0 dBFS | 0,52 | höchstens 37 ms |
| `saw` | −6,7 dBFS | −9,0 dBFS | 0,47 | höchstens 38 ms |
| `wobble` | −5,9 dBFS | −7,0 dBFS | 0,55 | höchstens 31 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 10⁻⁵.

## Grenzen

* Die Holzkugeln sind kein Stoßmodell. Ein Schlag ist ein Sprung in den Modenhüllkurven plus ein
  Rauschklick, Ort und Härte des Aufpralls fehlen.
* Die Säge hat kein Reibungsmodell für den Bogen. Sie besteht aus festen Sinusmoden mit Hüllkurve
  und einem Rauschanteil.
* Gleiten und Vibrato sind je Preset fest. Wie weit und wann das Blech gebogen wird, lässt sich nicht
  steuern.
* Beim Flexaton bestimmt velocity auch die Schlagfolge, lauter heißt also immer auch schneller.

## Quellen

Der Code nennt keine Quellen. Die Modenverhältnisse stehen dort ohne Herleitung.
