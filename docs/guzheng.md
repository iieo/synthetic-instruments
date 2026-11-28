# Guzheng

Eine chinesische Wölbbrettzither, mit Plektren an den Fingern gezupft. Im Modell ist die Saite ein
Paar aus Wellenleiter-Schleifen, angeregt durch einen gefilterten Rauschstoß. Dazu zwei schmale
Resonanzen für mitschwingende Saiten, ein Korpus aus Glockenfiltern, Tonhöhenbeugung und Tremolo
(Yaozhi). Kein Sample. Ausgabe in Stereo.

Datei: `instruments/guzheng.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/guzheng.mjs';
// meta.presets: ['pluck', 'bend', 'tremolo'], meta.range: [38, 86]
const [left, right] = render({ midi: 62, velocity: 0.8, duration: 1.8, preset: 'bend', seed: 1 });
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 38 bis 86 (D2 bis D6), Standard 62 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Zupfstärke: Pegel, Helligkeit, Anschlagspunkt |
| `duration` | 0,08 bis 20 s, Standard 1,8 | Danach wird leicht gedämpft. Bei `tremolo` die Länge des Wirbels |
| `preset` | `pluck`, `bend`, `tremolo`, Standard `pluck` | Spielweise |
| `seed` | Zahl, Standard 1 (abgerundet) | Verstimmung, Anschlagspunkt, Rauschen, Tremolo |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `pluck` zurück. Gleiche Parameter ergeben dieselben
Samples.

Nach der Haltedauer folgt ein Ausklang von 1,35 s · (260 Hz / f₀)^0,28, begrenzt auf 0,65 bis 2,2 s,
bei `tremolo` 1 s.

## Saite

Zwei Schleifen nach Karplus und Strong mit kubischer Interpolation (Hermite). Die Phasenverzögerung des
Schleifentiefpasses wird von der Verzögerung abgezogen, damit die Stimmung auch bei Beugung stimmt.
Die zweite Schleife steht für die zweite Schwingungsrichtung, 2,1 bis 3,2 Cent höher, mit 88 % der
Nachklingzeit und 90 % der Helligkeit.

```
T60 = 3,4 s · (260 Hz / f₀)^0,42           (1,0 bis 5,2 s)
h   = 0,18 + 0,78 · velocity^1,15           (0,12 bis 0,96)
g   = 0,42 − 0,32 · h ± 0,03                (Tiefpass in der Schleife, 0,04 bis 0,55)
```

Nach Ende der Haltedauer sinkt die Schleifenverstärkung in 0,15 s auf das 0,9978-Fache. Beim Anschlag
liegt die Tonhöhe um 0,32 % · velocity zu hoch und fällt mit der Zeitkonstante 31 ms zurück.

## Anschlag

Ein Rauschstoß von (2,2 + 3,2 · (1 − v)) ms mit Fenster sin^1,4, gefiltert durch Tiefpass bei
1200 Hz + 6800 Hz · v^1,35 + 1,4 · f₀ (900 bis 12 500 Hz) und Hochpass bei 85 Hz, dann mit sich selbst
nach β Perioden mal −0,78 überlagert. β = 0,14 + 0,06 · (1 − v) ± 0,01 (0,10 bis 0,24) ist der
Anschlagspunkt, ein harter Anschlag liegt näher am Steg. Die zweite Schleife bekommt 72 % davon. Dazu
ein Nagelklick über 160 Samples (Bandpass 3400 Hz + 1800 Hz · v, Q 1,3).

## Spielweisen

* `pluck`: ein Anschlag.
* `bend`: Die linke Hand drückt die Saite ab 60 ms in 0,22 s mit einem Kosinus um 2 Halbtöne höher.
  Ab 0,55 s gibt sie in 0,45 s auf 1,1 Halbtöne nach. Ab 0,22 s kommt ein Vibrato von ±0,14 Halbtönen
  mit 5,2 Hz dazu.
* `tremolo`: Anschläge mit 12,2 Hz + 1,5 Hz · velocity und ±12 % Streuung, bis 40 ms vor dem Ende
  der Dauer. Die Stärke jedes Anschlags schwankt mit einem festen Akzentmuster und Zufall, der erste
  ist am stärksten. Alle Anschläge treffen dieselben, schon schwingenden Schleifen.

## Mitschwingende Saiten und Korpus

Zwei sehr schmale Bandpässe auf die Summe der Saite: bei 1,5 · f₀ (höchstens 6500 Hz, Q 42, Anteil
0,11) und bei 2 · f₀ (höchstens 7500 Hz, Q 48, Anteil 0,07), mal 0,6 + 0,4 · velocity.

Korpus links und rechts leicht verschieden:

| Resonanz | links | rechts | Q | Anhebung |
| --- | --- | --- | --- | --- |
| 1 | 118 Hz | 124 Hz | 3,2 | +3,5 / +3,4 dB |
| 2 | 245 Hz | 258 Hz | 4,0 | +4,2 / +4,0 dB |
| 3 | 530 Hz | 560 Hz | 3,8 | +2,8 / +2,9 dB |
| 4 | 1380 Hz | 1460 Hz | 3,0 | +3,0 / +2,8 dB |
| 5 | 3150 Hz | 3320 Hz | 2,6 | +2,2 / +2,3 dB |

Links überwiegt die erste Schleife, rechts die zweite.

## Ausgang

Tiefpass bei 1500 Hz + 6200 Hz · velocity^1,45 + 1,2 · f₀ (1200 bis 12 000 Hz, rechts 3 % höher),
Hochpass bei 58 Hz. Frühe Reflexionen links bei 9, 17, 27 und 39 ms, rechts bei 11, 21, 31 und 44 ms,
jeweils mit 35 % des anderen Kanals (Anteil 0,18). Faktor 1,55 (`tremolo` 1,15) mal
(260 Hz / f₀)^0,16, Einblenden über 0,6 ms, lineares Ausblenden über 40 ms, weicher Begrenzer ab 0,84
bis höchstens 0,91.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- | --- |
| `pluck` | −0,8 dBFS | −1,5 dBFS | −12,6 dBFS | 0,97 | 2,69 bis 3,68 s | höchstens 30 ms |
| `bend` | −0,8 dBFS | −2,0 dBFS | −11,7 dBFS | 0,93 | 2,69 bis 3,68 s | höchstens 34 ms |
| `tremolo` | −0,8 dBFS | −2,6 dBFS | −17,0 dBFS | 0,91 | 2,80 s | höchstens 16 ms |

Bei velocity 0,3, 0,6 und 1 über jede dritte Taste (Seed 1) erreichen 10 bis 17 von 51 Tönen den
Begrenzer. Der größte Sprung liegt fast bei der Spitze, der Anschlag ist also sehr steil. Kein
ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 2 · 10⁻⁴.

## Grenzen

* Der Katalog nennt 21 Saiten über beweglichen Stegen und pentatonisch mitschwingende
  Resonanzsaiten. Im Code gibt es nur die eine angeschlagene Saite. Das Mitschwingen sind zwei
  Bandpässe auf Quinte und Oktave des gespielten Tons, nicht auf eine pentatonische Stimmung.
* Die Beugung bei `bend` ist fest: 2 Halbtöne hinauf, dann teilweise zurück. Weite und Zeitpunkt
  lassen sich nicht steuern.
* Laute Töne erreichen den Begrenzer.

## Quellen

Der Code nennt keine Quellen.
