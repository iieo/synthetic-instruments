# Dobro (Resonatorgitarre)

`instruments/dobro.mjs` ist eine Resonatorgitarre: eine Stahlsaitengitarre, deren Steg auf einem
gesponnenen Aluminiumkegel sitzt. Die Saite ist eine Summe von Teiltönen in zwei Polarisationen,
der Kegel eine Bank paralleler Bandpässe, die neben dem Holzkorpus mitklingen. Auf Wunsch gleitet
ein Slide in den Ton. Kein Sample.

Datei: `instruments/dobro.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/dobro.mjs';
// meta.presets: ['finger', 'slide', 'pick'], meta.range: [40, 84]
render({ midi: 62, velocity: 0.8, duration: 1.5, preset: 'finger', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 40 bis 84 (E2 bis C6), Standard 62 | Tonhöhe |
| `velocity` | 0,02 bis 1, Standard 0,8 | Anschlag: Pegel, Helligkeit, Anschlaggeräusch |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer, danach wird die Saite abgedämpft |
| `preset` | `finger`, `slide`, `pick`, Standard `finger` | Anschlagstelle, Helligkeit, Kegelanteil, Slide |
| `seed` | Zahl, Standard 1 | Abklingzeit, Anschlagstelle, Verstimmung der Polarisationen, Kegelmoden, Slide |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `finger`. Es gibt
keine Fehlermeldung. Der Zufallsgenerator wird aus `seed`, `midi` und Preset gebildet, gleiche
Parameter ergeben dieselben Samples.

Der Puffer ist `duration` + 0,38 s lang.

## Saite

Mit `p = (midi − 40) / 44`:

```
T60  = (3,8 s · (1 − 0,5 p) + 0,85 s) · (0,93 + 0,14 · r)
B    = 7,5·10⁻⁵ · 2^((midi − 40) / 18),   begrenzt auf 4·10⁻⁵ bis 4,5·10⁻⁴
f_k  = f₀ · k · √((1 + B k²) / (1 + B))
```

Bis zu 15 Teiltöne je Polarisation, solange f_k unter 0,43 · SR liegt. Die beiden Polarisationen
sind um 1,9 bis 3,3 Cent gegeneinander verstimmt (je zur Hälfte nach unten und oben), haben die
Gewichte 0,62 und 0,38, und die zweite klingt mit 78 % der Abklingzeit. Daraus entsteht eine
langsame Schwebung im Ausklang.

Amplitude von Teilton k:

```
a_k = Gewicht · (0,30 + 0,70 · |sin(k π β)|) · 1 / √(1 + (f_k / f_p)²) / k^0,85
f_p = 780 Hz + 6200 Hz · velocity^1,75 · bright,   begrenzt auf 700 bis 14 000 Hz
```

β ist die Anschlagstelle des Presets plus bis zu 0,03. Teiltöne unter 0,002 fallen weg. Abklingzeit
je Teilton: `max(40 ms, T60 · Faktor / (1 + (f_k / 2600 Hz)^1,25))`. Nach `duration` klingt jeder
Teilton mit höchstens 0,13 s ab. Der Anschlag wird über 1,6 ms mit einer Hann-Flanke eingeblendet.

## Anschlag und Slide

* Anschlaggeräusch: in den ersten 4 ms Rauschen durch einen Bandpass bei `3100 + 2000 · velocity`
  Hz, mit sin² gefenstert, Pegel `pickClick · velocity^1,35`.
* Nur bei `slide`: Die Tonhöhe beginnt 95 bis 130 Cent zu tief und erreicht den Zielton mit
  `e^(−t / 28 ms)`. Ab 0,14 s setzt über 0,22 s ein Vibrato von 11 Cent mit 5,1 bis 5,7 Hz ein.
  In den ersten 0,11 s kommt ein Reibegeräusch dazu, Rauschen durch einen Bandpass bei 2,2 kHz,
  Pegel `0,055 · (0,4 + 0,6 · velocity) · e^(−t / 40 ms)`.

## Korpus und Kegel

Zwei Wege laufen parallel:

* Holzkorpus: Hochpass 72 Hz, Anhebung bei 145 Hz (+2,4 dB) und bei 295 Hz (+2,2 dB), Anteil 0,72.
* Kegel: fünf parallele Bandpässe bei 960, 1430, 1980, 2440 und 3680 Hz (je ±3 %, Q 6,5 bis 9,
  Gewichte 0,95, 1,05, 0,90, 0,72 und 0,42), Anteil `coneMix · 1,45`.

Die Summe läuft durch einen Tiefpass bei `(1450 + 7400 · velocity^1,65) · bright` Hz, begrenzt auf
1100 bis 13 000 Hz. Pegel `(0,022 + 0,978 · velocity^1,5) · out · (1,06 − 0,10 p)`.

Zum Schluss vier frühe Reflexionen (8, 15,6, 24,8 und 35,5 ms, Gewichte 0,45, −0,35, 0,26 und
−0,18) durch einen Tiefpass bei 3400 Hz mit dem Anteil 0,15, eine Hann-Blende über die letzten
22 ms und eine weiche Begrenzung über 0,78 auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | Anschlagstelle β | Anschlaggeräusch | Kegelanteil | `bright` | Slide | `out` |
| --- | --- | --- | --- | --- | --- | --- |
| `finger` | 0,18 | 0,22 | 1,05 | 1,08 | nein | 0,42 |
| `slide` | 0,22 | 0,16 | 1,18 | 1,12 | ja | 0,40 |
| `pick` | 0,11 | 0,36 | 1,15 | 1,28 | nein | 0,38 |

## Grenzen

* Eine Note ist eine Saite. Andere Saiten schwingen nicht mit.
* Der Slide gleitet nur beim Einsatz von unten in den Ton. Ein Gleiten zwischen zwei Noten oder
  ein Slide nach unten gibt es nicht.
* Der Kegel ist eine feste Filterbank. Er wirkt nicht auf die Saite zurück und verlängert den
  Ausklang nicht. Das lange Sustain aus dem Katalog kommt allein aus den Abklingzeiten der Saite.
* Mono, kein Raum außer den vier frühen Reflexionen.
