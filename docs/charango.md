# Charango

Eine kleine andine Laute mit doppelten Saitenchören. Jeder Ton ist eine Summe gedämpfter Teiltöne für
zwei Saiten im Einklang und eine Oktavsaite, gefiltert durch die Resonanzen eines kleinen Korpus.
Kein Sample.

Datei: `instruments/charango.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/charango.mjs';
// meta.presets: ['finger', 'strum', 'tremolo'], meta.range: [64, 96]
render({ midi: 76, velocity: 0.8, duration: 1.5, preset: 'finger', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 64 bis 96 (E4 bis C7), Standard 76 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Anschlagstärke: Pegel und Helligkeit |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer, danach wird gedämpft. Puffer 0,28 s länger |
| `preset` | `finger`, `strum`, `tremolo`, Standard `finger` | Spielweise |
| `seed` | Zahl, Standard 1 | Verstimmung, Anschlagspunkt, Phasen, Tremolo |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt. Ein unbekanntes Preset klingt wie `finger`, bekommt aber andere Zufallswerte, weil der Name
in den Seed eingeht. Gleiche Parameter ergeben dieselben Samples.

## Saiten

Zwei Saiten im Einklang, um insgesamt 2,4 bis 4,2 Cent verstimmt. Die zweite setzt 1,2 bis 3,2 ms
später ein, Pegel 0,46 gegen 0,54, 92 % der Abklingzeit. Dazu immer eine Oktavsaite auf 2 · f₀
(±1,5 Cent, 2,5 ms später, Pegel Oktavanteil · (0,45 + 0,55 · velocity), 65 % der Abklingzeit,
höchstens 6 Teiltöne). Die Bedingung im Code, 2 · f₀ < 0,32 · fs, ist im ganzen Umfang erfüllt.

## Teiltöne

Je Saite bis zu 11 Teiltöne:

```
f_k = f · k · √((1 + 2,2·10⁻⁵ k²) / (1 + 2,2·10⁻⁵))
a_k = (0,32 + 0,68 · |sin(k π β)|) / √(1 + (f_k / f_c)^2,2) / k^0,92
f_c = (950 Hz + 6200 Hz · velocity^1,75) · Helligkeit   (800 Hz bis 14 kHz)
T60_k = T₀ / (1 + (f_k / 2100 Hz)^1,45),   T₀ = (1,65 s · (1 − 0,52 r) + 0,35 s) · (0,92 bis 1,08)
```

β liegt zwischen 0,19 und 0,25, r ist die Lage im Umfang von 0 bis 1, T60 mindestens 0,025 s. Nach
der Haltedauer gilt min(T60_k, 0,08 s). Teiltöne über 0,43 · fs oder unter dem Pegel 0,002 entfallen.
Einschwingen über 1,2 ms.

Ein Nagelklick von 3,8 ms (Bandpass 3200 Hz + 2200 Hz · velocity, Q 1,2, Pegel Nagelanteil ·
velocity^1,3) liegt auf jedem Anschlag.

## Spielweisen

* `finger`: ein Anschlag.
* `strum`: drei Anschläge desselben Tons bei 0, 12 und 25 ms mit den Pegeln 0,78, 0,56 und 0,44,
  velocity je 90 bis 100 %.
* `tremolo`: Anschläge im Mittel 11,2-mal pro Sekunde (±8 %), abwechselnd 0,82 und 0,62 (je ±10 %),
  bis 30 ms vor dem Ende der Haltedauer. Frühere Anschläge klingen weiter.

| Preset | Nagelanteil | Oktavanteil | Helligkeit | Ausgang |
| --- | --- | --- | --- | --- |
| `finger` | 0,24 | 0,22 | 1,02 | 0,68 |
| `strum` | 0,34 | 0,30 | 1,15 | 0,56 |
| `tremolo` | 0,28 | 0,24 | 1,08 | 0,52 |

## Korpus und Ausgang

Hochpass bei 175 Hz, Anhebungen bei 345 Hz (+3,6 dB), 580 Hz (+3,2 dB), 1120 Hz (+2,8 dB + 1,4 dB ·
velocity) und 2650 Hz (+2,2 dB + 2,0 dB · velocity), Tiefpass bei (1800 Hz + 7500 Hz ·
velocity^1,65) · Helligkeit (1300 bis 13 000 Hz). Pegel (0,022 + 0,978 · velocity^1,5) · Ausgang ·
(1,12 − 0,14 r). Frühe Reflexionen bei 6,8, 13,2, 21,5 und 30,5 ms mit wechselndem Vorzeichen
(Tiefpass 3,8 kHz, Anteil 0,14). Ausblenden über 18 ms, weicher Begrenzer ab 0,78 bis höchstens
0,91, erstes Sample 0.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `finger` | −0,8 dBFS | −5,0 dBFS | −10,6 dBFS | 0,68 | höchstens 22 ms |
| `strum` | −0,8 dBFS | −8,2 dBFS | −15,1 dBFS | 0,60 | höchstens 22 ms |
| `tremolo` | −0,8 dBFS | −4,6 dBFS | −12,5 dBFS | 0,63 | höchstens 46 ms |

Bei velocity 0,3, 0,6 und 1 über jede dritte Taste (Seed 1) erreichen 7 bis 9 von 33 Tönen den
Begrenzer. Kein ungültiger Wert, erstes und letztes Sample sind 0. Der Gleichanteil erreicht bei
`tremolo` 4 · 10⁻³.

## Grenzen

* Der Katalog spricht von fünf doppelten Chören in rückläufiger Stimmung. Im Code ist jeder Aufruf
  ein einzelner Ton auf einem Saitenpaar mit fester Oktavsaite. Die Stimmung der fünf Chöre kommt
  nicht vor.
* `strum` ist kein Akkord, sondern dreimal derselbe Ton kurz nacheinander.
* Beim Tremolo dämpft der Finger die Saiten zwischen den Anschlägen nicht.
* Laute Töne erreichen den Begrenzer.

## Quellen

Der Code nennt keine Quellen.
