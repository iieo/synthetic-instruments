# Konzertina

`instruments/concertina.mjs` ist eine Konzertina, ein kleines sechseckiges Handzuginstrument mit
Stahlzungen. Jeder Ton entsteht aus zwei leicht gegeneinander verstimmten Zungen, die additiv aus
Teiltönen gerechnet und danach durch feste Filter für Kammer und Gitter geschickt werden. Kein
Sample.

Datei: `instruments/concertina.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/concertina.mjs';
// meta.presets: ['english', 'anglo', 'soft'], meta.range: [48, 88]
render({ midi: 68, velocity: 0.8, duration: 1.5, preset: 'english', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 48 bis 88 (C3 bis E6), Standard 68 | Tonhöhe |
| `velocity` | 0,02 bis 1, Standard 0,8 | Balgdruck: Pegel, Helligkeit, Klappengeräusch |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer, danach schließt die Klappe |
| `preset` | `english`, `anglo`, `soft`, Standard `english` | Verstimmung, Helligkeit, Klick, Balgschütteln |
| `seed` | Zahl, Standard 1 | Streuung von Verstimmung, Kammerresonanzen, Klappenfilter und Balgschwankung |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. `midi` wird nicht gerundet, ein
Bruchteil ergibt eine Zwischenstimmung. Ein nicht endlicher Wert wird durch den Standard ersetzt,
ein unbekanntes Preset durch `english`. Es gibt keine Fehlermeldung. Der Zufallsgenerator wird aus
`seed`, `midi` und Preset gebildet, gleiche Parameter ergeben dieselben Samples.

Der Puffer ist `duration` + 65 ms Ausklang + 40 ms lang.

## Zungen

Zwei Zungen liegen symmetrisch um f₀ (A = 440 Hz, gleichstufig). Ihr Abstand ist
`detune · (0,85 + 0,3 · r)` Cent, jede ist um die Hälfte verschoben. Die tiefere Zunge hat das
Gewicht 0,54, die höhere 0,46. Beide laufen mit eigener Startphase.

Jede Zunge ist eine Summe aus bis zu 16 Teiltönen, solange k · f₀ unter 0,43 · SR bleibt:

```
w_k = g / k^(1,04 − 0,44 · velocity),   g = 1,05 für ungerade k, 0,92 für gerade k
```

Ein kräftiger Balgdruck macht den Abfall flacher und den Ton heller. Die Summe der beiden Zungen
läuft durch `tanh(x · (0,9 + 0,45 · velocity))`, das ergibt bei hohem Druck zusätzliche Obertöne.

## Balg

* Hüllkurve: Die Klappe öffnet in `0,026 − 0,013 · velocity` s. Der Anstieg ist
  `0,30 · min(1, t / 4 ms) + 0,70 · (0,5 − 0,5 cos(π t / T))`, also ein schneller Anteil und ein
  weicher. Nach `duration` schließt sie in 65 ms mit einer Kosinusflanke.
* Balgschütteln: ein Sinus mit 4,6 bis 5,5 Hz, der über 0,15 s einsetzt. Er moduliert den Pegel mit
  der Tiefe `shake` des Presets und die Tonhöhe fest um 1,8 Cent.
* Drift: ein geglätteter Zufallsweg (Glättung 0,9993) moduliert den Pegel um 8 % und die Tonhöhe um
  bis zu 10 Cent mal Driftwert.

## Geräusche

* Luft: weißes Rauschen durch einen Bandpass bei 4,2 kHz (Q 0,9), Pegel 0,018 mal Hüllkurve.
* Klappenklick: in den ersten 7 ms Rauschen durch einen Bandpass bei 1850 bis 2450 Hz (Q 1,3), mit
  sin² gefenstert, Pegel `click · (0,4 + 0,7 · velocity)`.

## Kammer und Filter

Nacheinander: Hochpass 110 Hz (Q 0,72), Anhebung bei 470 Hz ±5 % (Q 2, +2,8 dB), Anhebung bei
1240 Hz ±5 % (Q 2,2, +3,4 dB + 1,2 dB · velocity), Anhebung bei 2650 Hz für das Gitter (Q 1,8,
+2,4 dB + 1,8 dB · velocity) und ein Tiefpass bei

```
f_c = (1500 Hz + 5600 Hz · velocity^1,65) · bright · (0,85 + 0,3 · (midi − 48) / 40)
```

begrenzt auf 1100 bis 11 500 Hz. Der Pegel ist `(0,022 + 0,978 · velocity^1,52) · out`.

Danach kommen vier frühe Reflexionen (7,4, 14,2, 22,6 und 31,5 ms mit den Gewichten 0,44, −0,34,
0,25 und −0,18) durch einen Tiefpass bei 3400 Hz, Anteil 0,14. Die letzten 14 ms werden mit einer
Hann-Flanke auf null geblendet. Zum Schluss begrenzt eine weiche Kennlinie alles über 0,78 mit
`tanh` auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | Verstimmung | `bright` | Klick | Schütteln | Pegel `out` |
| --- | --- | --- | --- | --- | --- |
| `english` | 2,8 Cent | 1,05 | 0,16 | 0,08 | 0,15 |
| `anglo` | 5,4 Cent | 1,22 | 0,24 | 0,12 | 0,14 |
| `soft` | 1,8 Cent | 0,76 | 0,09 | 0,05 | 0,17 |

## Grenzen

* Die beiden Bauarten unterscheiden sich nur in den Zahlen der Tabelle. Dass die Anglo auf Zug und
  Druck verschiedene Töne gibt, ist nicht nachgebildet. Auch die englische Konzertina klingt auf Zug
  und Druck gleich.
* Die „kleine Holzkammer“ aus dem Katalog besteht aus festen Anhebungsfiltern, nicht aus einem
  Modell der Zungenkammer.
* Die Zungen sind feste Teiltonreihen ohne Einschwingverhalten der Zunge selbst.
* Mono, kein Raum außer den vier frühen Reflexionen.
