# Mellotron

`instruments/mellotron.mjs` ahmt ein Mellotron nach, ein Tasteninstrument, das für jede Taste ein
Stück Magnetband abspielt. Hier gibt es kein Band und keine Samples. Der Ton wird additiv aus
Teiltönen gerechnet, und die Eigenheiten des Bandlaufs kommen als Tonhöhenschwankung, Rauschen,
Kopfklick, Sättigung und Bandbegrenzung dazu.

Datei: `instruments/mellotron.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/mellotron.mjs';
// meta.presets: ['strings', 'flute', 'choir'], meta.range: [43, 77]
render({ midi: 60, velocity: 0.8, duration: 1.5, preset: 'strings', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 43 bis 77 (G2 bis F5), Standard 60 | Tonhöhe, 35 Tasten |
| `velocity` | 0,02 bis 1, Standard 0,8 | Pegel, Helligkeit, Sättigung, Kopfklick |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer |
| `preset` | `strings`, `flute`, `choir`, Standard `strings` | Welches Band |
| `seed` | Zahl, Standard 1 | Verstimmung der Stimmen, Phasen, Gleichlaufschwankung, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird nicht gerundet. Ein nicht
endlicher Wert wird durch den Standard ersetzt, ein unbekanntes Preset durch `strings`. Es gibt
keine Fehlermeldung. Der Zufallsgenerator wird aus `seed`, `midi` und Preset gebildet, gleiche
Parameter ergeben dieselben Samples.

Der Puffer ist `duration` + Ausklang des Presets + 60 ms lang.

## Stimmen und Teiltöne

Jedes Band besteht aus einer bis vier Stimmen mit fester Verstimmung plus einer Streuung von
±1,1 Cent. Jede Stimme hat eigenes Vibrato mit der Rate des Presets ±8 %, das über 0,22 s einsetzt.
Das Vibrato moduliert auch den Pegel der Stimme um 6 %. Die Stimmen werden gemittelt.

Teiltöne (bei `flute` bis 6, sonst bis 12, jeweils unter 0,42 · SR):

| Preset | Gewicht von Teilton k |
| --- | --- |
| `strings` | 1 / k^(1,08 − 0,28 · velocity), gerade Teiltöne mal 0,92 |
| `flute` | Grundton 1, darüber 0,34 / k^(1,55 − 0,55 · velocity) |
| `choir` | 1 / k^(1,18 − 0,34 · velocity) |

Ein stärkerer Anschlag macht alle drei Bänder heller.

## Bandlauf

Die Tonhöhe aller Stimmen wird gemeinsam verschoben, in Cent:

```
−14 · e^(−t / 16 ms)              Anlauf des Bandes
+ 4,2 · sin(2π · f_wow · t)        Wow, 0,85 bis 1,3 Hz
+ 2,4 · sin(2π · f_flutter · t)    Flutter, 6,4 bis 8,6 Hz
+ 18 · Drift                       geglätteter Zufallsweg, Glättung 0,9994
```

Hüllkurve: ein schneller Anteil `0,22 · min(1, t / 6 ms)` und ein weicher Anstieg
`0,78 · (0,5 − 0,5 cos(π t / atk))`. Nach `duration` fällt sie mit einer Kosinusflanke über die
Ausklangzeit des Presets.

## Geräusch und Formanten

* `flute`: Rauschen durch einen Bandpass bei 2,1 kHz, Pegel `(0,28 · e^(−t / 32 ms) + 0,055) ·
  (0,5 + 0,6 · velocity)`, also ein kurzer Anblasstoß und ein leiser Atem.
* `strings`: Rauschen durch einen Bandpass bei 1,65 kHz, Pegel 0,04 + 0,04 · velocity.
* `choir`: derselbe Bandpass, Pegel 0,05 + 0,04 · velocity.

Formanten: `strings` läuft durch drei Anhebungen (280 Hz +3 dB, 530 Hz +2,5 dB, 2350 Hz
+2,8 dB + 2,2 dB · velocity). `choir` mischt 0,32 Teile Direktsignal mit 1,45 Teilen aus drei
parallelen Bandpässen bei 580, 1120 und 2480 Hz (Gewichte 0,72, 0,55 und 0,28 + 0,25 · velocity),
was einem „ah“ nahekommt. `flute` hat keine Formanten.

## Bandkopf und Signalweg

* Kopfklick: in den ersten 11 ms Rauschen durch einen Bandpass bei 1,4 kHz, mit sin² gefenstert,
  Pegel `0,14 · (0,4 + 0,6 · velocity)`.
* Bandrauschen: Bandpass bei 3,2 kHz, Pegel `hiss` des Presets mal Hüllkurve. Es läuft nur, solange
  der Ton klingt.
* Sättigung: `tanh(x · (1,15 + 0,65 · velocity)) / (1,05 + 0,25 · velocity)`.
* Danach Hochpass 115 Hz, Kopfresonanz bei 210 Hz (+2,4 dB) und ein Tiefpass bei
  `tapeLp · (0,48 + 0,72 · velocity^1,35)`, begrenzt auf 900 bis 7500 Hz.
* Pegel `(0,025 + 0,975 · velocity^1,48) · out`.

Zum Schluss vier frühe Reflexionen (11, 19, 29 und 41 ms, Gewichte 0,42, −0,34, 0,25 und −0,18)
durch einen Tiefpass bei 2400 Hz mit dem Anteil 0,16, eine Hann-Blende über die letzten 20 ms und
eine weiche Begrenzung über 0,78 auf höchstens 0,91. Das erste Sample ist 0.

## Presets

| Preset | Stimmen und Verstimmung (Cent) | Vibrato | Anstieg | Ausklang | Rauschen | Band-Tiefpass | `out` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `strings` | 3: −5,5, 0, +5,2 | 5,1 Hz, 7,5 Cent | 48 ms | 160 ms | 0,011 | 4200 Hz | 0,19 |
| `flute` | 1: 0 | 4,8 Hz, 9,5 Cent | 36 ms | 110 ms | 0,016 | 3600 Hz | 0,21 |
| `choir` | 4: −8,5, −2,5, +2,8, +8,2 | 5,4 Hz, 11 Cent | 68 ms | 220 ms | 0,013 | 3400 Hz | 0,22 |

## Grenzen

* Das Band eines echten Mellotrons ist nach etwa acht Sekunden zu Ende. Das Modell hält jeden Ton
  bis zu 15 s ohne Abbruch.
* Die Bänder sind keine Aufnahmen. Streicher, Flöte und Chor sind Teiltonreihen mit Filtern, deshalb
  fehlt die Eigenart einzelner Musiker auf den Originalbändern.
* Die Gleichlaufschwankung ist je Ton unabhängig. In einem echten Gerät teilen sich alle Tasten
  einen Antrieb.
* Mono, kein Raum außer den vier frühen Reflexionen.
