# Drehleier

Eine Drehleier: ein mit Kolophonium bestrichenes Rad streicht die Saiten ohne Ende, Tasten mit
Tangenten verkürzen die Melodiesaiten. Im Modell sind zwei Melodiesaiten eine Summe von Harmonischen,
dazu wahlweise zwei Bordunsaiten und das Schnarren des Trompette-Stegs. Kein Sample, kein Modell der
Reibung.

Datei: `instruments/hurdy-gurdy.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/`
gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/hurdy-gurdy.mjs';
// meta.presets: ['melody', 'drone', 'trompette'], meta.range: [50, 81]
render({ midi: 65, velocity: 0.8, duration: 1.5, preset: 'trompette', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 50 bis 81 (D3 bis A5), Standard 65 | Tonhöhe der Melodiesaiten. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Pegel und Helligkeit, schnellerer Einsatz |
| `duration` | 0,05 bis 15 s, Standard 1,5 | Haltedauer. Danach 0,11 s Ausklang und 0,06 s Rest |
| `preset` | `melody`, `drone`, `trompette`, Standard `melody` | Saiten |
| `seed` | Zahl, Standard 1 | Verstimmung, Radtempo, Phasen, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt. Ein unbekanntes Preset klingt wie `melody`, bekommt aber andere Zufallswerte, weil der Name in
den Seed eingeht. Gleiche Parameter ergeben dieselben Samples.

## Melodiesaiten

Zwei Saiten, um insgesamt 2,6 bis 4 Cent verstimmt, Pegel 0,56 und 0,44. Jede hat bis zu 16
Harmonische mit dem Gewicht 1 / k^(1,04 − 0,40 · velocity), solange k · f₀ unter 0,43 · fs liegt. Ein
härterer Strich macht das Spektrum flacher.

## Rad

Das Rad dreht sich 1,95- bis 2,4-mal pro Sekunde. Im Takt der Drehung schwankt der Pegel um ±12 %
(`drone` ±15 %, `trompette` ±22 %) und die Tonhöhe um ±2,6 Cent. Dazu kommt ein langsames
Zufallswandern von Pegel und Tonhöhe. Das Kolophonium ist Rauschen durch einen Bandpass bei 3100 Hz
(Q 0,85), Pegel 0,055 + 0,05 · velocity. Die Tangente gibt beim Einsatz einen 8 ms langen Klick
(Bandpass 1650 Hz).

Der Einsatz dauert 32 ms − 14 ms · velocity: 30 % des Pegels in den ersten 6 ms, der Rest als
Kosinus. Das Ausklingen ist ein Kosinus über 0,11 s.

## Bordun und Trompette

Bei `drone` und `trompette` klingen zwei Bordunsaiten mit, beide mit dem Rad moduliert:

* f₀ / 2 mit den Harmonischen 1; 0,62; 0,42; 0,25 (Anteil 0,65),
* 0,75 · f₀ mit den Harmonischen 1; 0,55; 0,30 (Anteil 0,35).

Der Trompette-Steg schnarrt zweimal pro Radumdrehung: ein Impuls e^(−Phase / 0,16) mal
0,35 + 0,65 · velocity, der ein Gemisch aus einer Rechteckform (aus der Phase des tiefen Borduns) und
Rauschen durch Bandpässe bei 1480 Hz (Q 2,8) und 2650 Hz (Q 3,2) schickt.

| Preset | Bordun | Schnarren | Radmodulation | Helligkeit | Ausgang |
| --- | --- | --- | --- | --- | --- |
| `melody` | 0 | 0 | 0,12 | 1,05 | 0,19 |
| `drone` | 0,30 | 0 | 0,15 | 1,00 | 0,17 |
| `trompette` | 0,24 | 0,42 | 0,22 | 1,15 | 0,16 |

## Korpus und Ausgang

Die Summe geht durch tanh(0,85 · x), dann Hochpass bei 85 Hz, Anhebungen bei 215 Hz (+3,2 dB),
450 Hz (+3,0 dB), 1050 Hz (+3,8 dB + 1,8 dB · velocity) und 2150 Hz (+2,5 dB + 1,8 dB · velocity),
Tiefpass bei (1450 Hz + 5400 Hz · velocity^1,65) · Helligkeit · (0,88 + 0,25 r) (1000 bis
11 000 Hz, r = Lage im Umfang). Pegel (0,022 + 0,978 · velocity^1,5) · Ausgang. Frühe Reflexionen bei
8,6, 16,4, 26,0 und 37,2 ms mit wechselndem Vorzeichen (Tiefpass 2,9 kHz, Anteil 0,15). Ausblenden
über 18 ms, weicher Begrenzer ab 0,78 bis höchstens 0,91, erstes Sample 0.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `melody` | −5,7 dBFS | −10,3 dBFS | 0,55 | höchstens 26 ms |
| `drone` | −6,4 dBFS | −11,3 dBFS | 0,54 | höchstens 24 ms |
| `trompette` | −7,1 dBFS | −11,5 dBFS | 0,56 | höchstens 33 ms |

Kein ungültiger Wert, erstes und letztes Sample sind 0, der Gleichanteil liegt unter 10⁻¹⁰.

## Grenzen

* Die Bordunsaiten folgen dem gespielten Ton (Oktave darunter und Quarte darunter). Auf einer echten
  Drehleier sind sie fest gestimmt und ändern sich nicht mit der Melodie.
* Die Saiten entstehen additiv. Reibung am Rad und deren Unregelmäßigkeit sind nur als Modulation
  und Rauschen angedeutet.
* Das Schnarren folgt fest der Radumdrehung. Einzelne Schläge aus dem Handgelenk lassen sich nicht
  setzen.

## Quellen

Der Code nennt keine Quellen.
