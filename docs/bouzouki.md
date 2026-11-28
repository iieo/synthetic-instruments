# Bouzouki

Eine griechische Langhalslaute mit doppelten Stahlsaitenchören, mit dem Plektrum angeschlagen. Jeder
Ton ist eine Summe gedämpfter Teiltöne je Saite, gefiltert durch die Resonanzen eines Schalenkorpus.
Kein Sample.

Datei: `instruments/bouzouki.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/bouzouki.mjs';
// meta.presets: ['pick', 'tremolo', 'warm'], meta.range: [50, 91]
render({ midi: 69, velocity: 0.8, duration: 1.5, preset: 'pick', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 50 bis 91 (D3 bis G6), Standard 69 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Anschlagstärke: Pegel und Helligkeit |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer, danach wird gedämpft. Puffer 0,32 s länger |
| `preset` | `pick`, `tremolo`, `warm`, Standard `pick` | Spielweise |
| `seed` | Zahl, Standard 1 | Verstimmung im Chor, Anschlagspunkt, Phasen, Tremolo |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt. Ein unbekanntes Preset klingt wie `pick`, bekommt aber andere Zufallswerte, weil der Name in
den Seed eingeht. Gleiche Parameter ergeben dieselben Samples.

## Chor

Zwei Saiten im Einklang, um insgesamt 3,2 bis 5,4 Cent gegeneinander verstimmt. Die zweite setzt 1,8
bis 4 ms später ein, ist leiser (0,48 gegen 0,55) und klingt mit 94 % der Zeit ab. Unter midi 62 kommt
eine Oktavsaite dazu (Pegel 0,24 · (0,55 + 0,45 · velocity), ±1,5 Cent, 2,8 ms später, 72 % der Zeit,
höchstens 7 Teiltöne). So steht es im Code für die tiefen Chöre der griechischen Bouzouki.

## Teiltöne

Je Saite bis zu 14 Teiltöne:

```
f_k = f · k · √((1 + B k²) / (1 + B)),   B = 1,1·10⁻⁴ · 2^((midi − 50) / 18)   (7·10⁻⁵ bis 5·10⁻⁴)
a_k = (0,30 + 0,70 · |sin(k π β)|) / √(1 + (f_k / f_c)²) / k^0,86
f_c = (850 Hz + 6800 Hz · velocity^1,75) · Helligkeit   (750 Hz bis 14,5 kHz)
```

β ist der Anschlagspunkt des Presets plus 0 bis 0,03. Teiltöne über 0,43 · fs oder mit einem Pegel
unter 0,002 entfallen. Jeder Teilton ist ein gedämpfter komplexer Zeiger, über 1 ms eingeblendet.
Nachklingzeit:

```
T60_k = T₀ / (1 + (f_k / 2400 Hz)^1,32),   T₀ = (2,6 s · (1 − 0,58 r) + 0,45 s) · (0,92 bis 1,08)
```

r ist die Lage im Umfang von 0 bis 1, T60 mindestens 0,03 s. Nach der Haltedauer gilt
min(T60_k, 0,095 s).

Dazu kommt ein Plektrumklick: 3,2 ms Rauschen, Bandpass bei 3600 Hz + 2400 Hz · velocity (Q 1,3),
Pegel Klickanteil · velocity^1,35.

## Tremolo

Bei `tremolo` folgen die Anschläge im Mittel 11,6-mal pro Sekunde mit ±8 % Streuung, bis 30 ms vor
dem Ende der Haltedauer. Abwärts- und Aufwärtsschläge wechseln mit 0,84 und 0,66 (je ±10 %). Jeder
Anschlag erzeugt einen neuen Satz Teiltöne, die vorigen klingen weiter.

## Presets

| Preset | Anschlagspunkt β | Klickanteil | Helligkeit | Ausgang |
| --- | --- | --- | --- | --- |
| `pick` | 0,14 | 0,30 | 1,10 | 0,60 |
| `tremolo` | 0,13 | 0,28 | 1,12 | 0,46 |
| `warm` | 0,24 | 0,15 | 0,76 | 0,64 |

## Korpus und Ausgang

Hochpass bei 95 Hz, Anhebungen bei 155 Hz (+3,4 dB), 275 Hz (+3,2 dB), 540 Hz (+2,4 dB), 1780 Hz
(+2,6 dB + 1,8 dB · velocity) und 3250 Hz (+1,8 dB + 1,8 dB · velocity), dann Tiefpass bei
(1600 Hz + 7800 Hz · velocity^1,65) · Helligkeit (1200 bis 13 000 Hz). Pegel
(0,022 + 0,978 · velocity^1,5) · Ausgang · (1,08 − 0,12 r). Frühe Reflexionen bei 7,6, 15,2, 24,2
und 34,5 ms mit wechselndem Vorzeichen (Tiefpass 3,4 kHz, Anteil 0,15). Ausblenden über 20 ms,
weicher Begrenzer ab 0,78 bis höchstens 0,91, erstes Sample 0.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `pick` | −0,8 dBFS | −4,3 dBFS | −13,4 dBFS | 0,61 | höchstens 24 ms |
| `tremolo` | −0,8 dBFS | −3,8 dBFS | −13,1 dBFS | 0,53 | höchstens 64 ms |
| `warm` | −0,8 dBFS | −2,1 dBFS | −13,4 dBFS | 0,51 | höchstens 13 ms |

Bei velocity 0,3, 0,6 und 1 über jede dritte Taste (Seed 1) erreichen 10 bis 14 von 42 Tönen den
Begrenzer. Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 10⁻³.

## Grenzen

* Ein Aufruf ist ein einzelner Ton auf einem Chor. Die Stimmung der Chöre und welcher Chor gespielt
  wird, kommen nicht vor, nur ob midi unter 62 liegt.
* Beim Tremolo dämpft das Plektrum die Saite nicht zwischen zwei Anschlägen.
* Laute Töne erreichen den Begrenzer, die Spitzen werden dort weich abgeflacht.
* Der Korpus ist eine feste Kette von Filtern, kein Modell der Schale.

## Quellen

Der Code nennt keine Quellen.
