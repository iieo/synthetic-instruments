# Bansuri

Eine indische Bambus-Querflöte. Der Ton ist eine Summe von sechs Harmonischen mit Atemrauschen,
Anblasgeräusch, Vibrato und einem Gleiten in den Ton (Meend). Kein Sample, kein Modell der Röhre.
Ausgabe in Stereo.

Datei: `instruments/bansuri.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/bansuri.mjs';
// meta.presets: ['bamboo', 'meend', 'breathy'], meta.range: [53, 89]
const [left, right] = render({ midi: 69, velocity: 0.8, duration: 1.6, preset: 'meend', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 53 bis 89 (F3 bis F6), Standard 69 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Atemdruck: Lautstärke, Obertöne, Rauschanteil |
| `duration` | 0,08 bis 20 s, Standard 1,6 | Haltedauer. Danach 0,24 s Ausklang |
| `preset` | `bamboo`, `meend`, `breathy`, Standard `bamboo` | Spielweise |
| `seed` | Zahl, Standard 1 (abgerundet) | Vibratotempo, Atemschwankung, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `bamboo` zurück. Gleiche Parameter ergeben dieselben
Samples.

## Ton

Der Grundton ist f₀ (A = 440 Hz, gleichstufig). Mit r = Lage im Umfang von 0 bis 1 und v = velocity
haben die Harmonischen die Gewichte:

| Harmonische | Gewicht |
| --- | --- |
| 1 | 1 |
| 2 | (0,14 + 0,52 v^1,35) · (1 − 0,35 r) |
| 3 | (0,05 + 0,28 v^1,55) · (1 − 0,45 r) |
| 4 | (0,02 + 0,14 v^1,75) · (1 − 0,55 r) |
| 5 | (0,008 + 0,07 v^1,9) · (1 − 0,65 r) |
| 6 | (0,003 + 0,035 v^2) · (1 − 0,7 r) |

Harmonische ab 0,44 · fs entfallen. Die Obertöne öffnen sich nach dem Anblasen: Faktor
0,45 + 0,55 · (1 − e^(−t / 95 ms)). Das Vibrato bewegt sie zusätzlich um ±18 %.

## Hüllkurve, Vibrato, Meend

* Einschwingen als Kosinus über 68 ms (`breathy` 85 ms), Ausklingen als Kosinus über 0,24 s.
* Vibrato 4,6 bis 5,1 Hz, leicht mit 1,1 Hz frequenzmoduliert, ab 0,22 s über 0,28 s eingeblendet.
  Tiefe ±0,10 Halbtöne, bei `meend` ±0,22. Die Lautstärke schwankt im selben Takt um ±7,5 %.
* Alle 55 bis 95 ms wählt der Atem ein neues Ziel von ±4,5 % in der Lautstärke, sehr langsam
  angesteuert. In die Tonhöhe geht derselbe Wert mal 0,25 in Halbtönen, also höchstens ±0,011
  Halbtöne.
* Jeder Ton setzt 0,14 Halbtöne zu tief an und erreicht die Tonhöhe mit der Zeitkonstante 32 ms.
  Bei `meend` gleitet er stattdessen in 0,26 s mit einem Kosinus von 2 Halbtönen unter dem Ziel
  hinauf.

## Atem und Anblasgeräusch

Zwei Rauschbänder liegen unter dem Ton: Bandpass bei 2,1 · f₀ (500 bis 4200 Hz, Q 1,4) und bei
2400 Hz + 2200 Hz · velocity (1800 bis 6200 Hz, Q 1,1). Der Atemanteil ist 0,13 bei `bamboo`, 0,11
bei `meend` und 0,22 bei `breathy`. Das Anblasgeräusch ist Rauschen durch einen Bandpass bei
2,8 · f₀ + 400 Hz (1200 bis 5800 Hz, Q 2) mit der Hüllkurve e^(−t / 32 ms) · (1 − e^(−t / 4 ms)), bei
`breathy` 1,4-mal so stark.

## Röhre und Ausgang

Eine Anhebung um +2,5 dB bei 1,05 · f₀ links und +2,4 dB bei 1,08 · f₀ rechts (220 bis 1800 Hz,
Q 1,8) steht für die Röhre. Danach Tiefpass bei f₀ · (1,6 + 2,8 v^1,3) + 500 Hz + 1800 Hz · v (900 bis
10 500 Hz, rechts 3 % höher) und Hochpass bei 120 Hz. Der Pegel ist 0,04 + 0,96 · v^1,5.

Links und rechts mischen Ton, Rauschbänder und Anblasgeräusch etwas verschieden. Frühe Reflexionen
links bei 11, 23 und 37 ms, rechts bei 14, 27 und 42 ms (Anteil 0,19). Zum Schluss Faktor 0,145 und
ein weicher Begrenzer ab 0,84 bis höchstens 0,91.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `bamboo` | −7,4 dBFS | −10,6 dBFS | 0,37 | höchstens 25 ms |
| `meend` | −7,4 dBFS | −10,7 dBFS | 0,36 | höchstens 20 ms |
| `breathy` | −7,3 dBFS | −10,4 dBFS | 0,38 | höchstens 18 ms |

Kein ungültiger Wert, Gleichanteil unter 10⁻⁶. Das erste Sample ist 0, das letzte nicht ganz: Die
frühen Reflexionen reichen über das Ende des Puffers hinaus und werden abgeschnitten (beim Standardton
etwa 1,7 · 10⁻⁴).

## Grenzen

* Kein physikalisches Modell der Flöte. Ton und Rauschen sind getrennt erzeugt, Überblasen und
  Grifflöcher gibt es nicht.
* Meend ist fest: immer 2 Halbtöne von unten in 0,26 s. Ein Gleiten vom vorigen Ton aus ist nicht
  möglich, weil jeder Aufruf ein einzelner Ton ist.
* Am Ende fehlt eine Ausblendung, siehe Messwerte.

## Quellen

Der Code nennt keine Quellen.
