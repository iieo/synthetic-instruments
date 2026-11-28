# Wurlitzer 200A

`instruments/wurlitzer.mjs` ist ein elektromechanisches Zungen-Piano nach dem Vorbild des
Wurlitzer 200A. Ein Filzhammer schlägt eine flache Stahlzunge an. Die Zunge ist eine Summe
gedämpfter Moden, der elektrostatische Tonabnehmer eine asymmetrische Kennlinie, die bei kräftigem
Anschlag das Knurren („Bark“) liefert. Dazu kommen Tremolo, Lautsprecher und frühe Reflexionen.
Kein Sample.

Datei: `instruments/wurlitzer.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/wurlitzer.mjs';
// meta.presets: ['classic', 'tremolo', 'bark'], meta.range: [33, 96]
render({ midi: 60, velocity: 0.8, duration: 1.5, preset: 'classic', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 33 bis 96 (A1 bis C7), Standard 60 | Tonhöhe, 64 Tasten |
| `velocity` | 0,02 bis 1, Standard 0,8 | Anschlag: Pegel, Obertöne, Bark, Hammergeräusch |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer, danach greift der Dämpfer |
| `preset` | `classic`, `tremolo`, `bark`, Standard `classic` | Tonabnehmer, Tremolo, Helligkeit |
| `seed` | Zahl, Standard 1 | Abklingzeit, Lage der Biegemoden, Phasen, Tremolo |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `classic`. Es gibt
keine Fehlermeldung. Der Zufallsgenerator wird aus `seed`, `midi` und Preset gebildet, gleiche
Parameter ergeben dieselben Samples.

Mit `p = (midi − 33) / 63` (0 im Bass, 1 im Diskant) ist der Puffer `duration` +
`2,5 · (0,065 + 0,045 · (1 − p)) + 0,08` s lang.

## Zunge

Abklingzeit des Grundtons:

```
T60 = (4,2 s · (1 − 0,68 p) + 0,55 s) · (0,94 + 0,12 · r)
```

Acht Moden, jede als gedämpfte komplexe Schwingung:

| Mode | Frequenz | Amplitude | Faktor auf T60 |
| --- | --- | --- | --- |
| Grundton | f₀ | 1 | 1 |
| zweite Polarisation | f₀ + 1,8 Cent | 0,16 | 0,82 |
| 2. Teilton | 2,0005 f₀ | 0,14 + 0,34 v² | 0,56 |
| 3. Teilton | 3,0018 f₀ | 0,05 + 0,22 v^2,2 | 0,36 |
| 4. Teilton | 4,004 f₀ | 0,02 + 0,12 v^2,5 | 0,24 |
| 5. Teilton | 5,008 f₀ | 0,01 + 0,07 v^2,6 | 0,17 |
| 2. Biegemode | (6,26 bis 6,30) f₀ | 0,04 + 0,16 v² | 0,055 |
| 3. Biegemode | (10,8 bis 10,9) f₀ | 0,015 + 0,07 v^2,2 | 0,022 |

v ist `velocity`. Moden über 0,43 · SR fallen weg. Die Abklingzeit jeder Mode ist
`max(18 ms, T60 · Faktor / (1 + (f / 3800 Hz)^1,15))`. Die zweite Polarisation erzeugt eine
langsame Schwebung von etwa 1,8 Cent, die beiden Biegemoden klingen nur im Anschlag. Der Grundton
startet mit Phase 0, die übrigen mit bis zu 0,4 rad.

Nach `duration` greift der Dämpfer: jede Mode klingt dann mit `min(T, 0,065 + 0,045 · (1 − p))` s
ab. Der Anschlag wird über `max(8 Samples, 2,2 ms − 1,2 ms · velocity)` mit einer Hann-Flanke
eingeblendet.

## Tonabnehmer

```
x   = Zunge · drive · (0,28 + 1,15 · velocity^1,75)
a   = asym · (0,35 + 0,95 · velocity^1,4)
cap = (x + a · x²) / (1 + 0,42 · |x|)
y   = tanh(0,85 · cap)
```

Das quadratische Glied erzeugt gerade Obertöne, `tanh` begrenzt. Beides wächst mit dem Anschlag,
daraus entsteht das Bark. Ein Hochpass bei 32 Hz entfernt den Gleichanteil, den das quadratische
Glied erzeugt.

## Hammer

In den ersten `8 ms + 5 ms · (1 − velocity)` kommt Rauschen dazu, mit sin² gefenstert: ein dumpfer
Anteil durch einen Bandpass bei `320 + 900 · velocity + 400 · p` Hz (Pegel `0,22 · velocity^1,4`)
und ein Klick durch einen Bandpass bei `2400 + 2000 · velocity` Hz (Pegel `0,08 · velocity^1,8`).

## Tremolo und Lautsprecher

Das Tremolo senkt den Pegel um `tremDepth · lfo^1,35`, mit `lfo = 0,5 + 0,5 sin(2π f t + φ)`, Rate
`tremRate` ±3 %. Alle Presets haben ein Tremolo, bei `classic` und `bark` ist es mit 6 % und 5 % kaum
hörbar.

Lautsprecher: Hochpass 72 Hz, Anhebung bei `1200 + 450 · velocity` Hz (Q 1,15, +2,4 dB +
2,8 dB · velocity) und ein Tiefpass bei

```
f_c = (950 Hz + 5400 Hz · velocity^1,9 · bright) · (0,78 + 0,45 p)
```

begrenzt auf 750 bis 10 500 Hz. Pegel `(0,03 + 0,97 · velocity^1,08) · out · (1,08 − 0,16 p)`.

Zum Schluss vier frühe Reflexionen (8,5, 15,5, 24,5 und 34 ms, Gewichte 0,45, −0,34, 0,26 und
−0,18) durch einen Tiefpass bei 2800 Hz mit dem Anteil 0,13, eine Hann-Blende über die letzten
18 ms und eine weiche Begrenzung über 0,78 auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | `drive` | `asym` | Tremolo | `bright` | `out` |
| --- | --- | --- | --- | --- | --- |
| `classic` | 1,75 | 0,42 | 6 %, 5,6 Hz | 1,05 | 0,36 |
| `tremolo` | 1,68 | 0,38 | 44 %, 5,8 Hz | 1,00 | 0,40 |
| `bark` | 2,55 | 0,62 | 5 %, 5,6 Hz | 1,24 | 0,34 |

## Grenzen

* Der Tonabnehmer ist eine feste Kennlinie auf der Summe der Moden, kein Modell des Kondensators
  zwischen Zunge und Platte.
* Der Dämpfer verkürzt nur die Abklingzeiten. Ein Geräusch des Dämpfers gibt es nicht.
* Das Tremolo läuft je Note mit eigener Phase. Im echten Instrument wirkt ein gemeinsames Tremolo
  auf alle Tasten.
* Mono, kein Verstärker außer der linearen Lautsprecherkurve.
