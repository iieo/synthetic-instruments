# Dub-Sirene

`instruments/dub-siren.mjs` ist die Sirenenbox der Reggae- und Dub-Soundsystems. In der Kiste
steckt ein einfacher Oszillator, dessen Tonhöhe ein LFO hoch und runter zieht, mit Knöpfen für
Rate und Tiefe. Den Rest macht das Bandecho dahinter: Jede Wiederholung kommt etwas dunkler und
etwas angezerrt zurück, und mit viel Rückkopplung trägt sich der Ruf fast von selbst weiter.

Umfang: MIDI 36 bis 96 für den Grundton. Ausgabe stereo, 48 kHz.

```js
import { render, meta } from './instruments/dub-siren.mjs';
// meta.presets: ['classic', 'alarm', 'whoop', 'laser', 'trill'], meta.lfo: ['square', 'triangle', 'saw', 'saw-down']
const [L, R] = render({ preset: 'classic', midi: 69, duration: 1.6, bpm: 75 });
const call = render({ preset: 'whoop', midi: 57, lfo: 'saw', rate: 1.2, depth: 12, feedback: 0.85 });
```

| Name | Bedeutung |
| --- | --- |
| `preset` | `classic`, `alarm`, `whoop`, `laser` oder `trill` |
| `midi` | Grundton 36 bis 96. Der LFO zieht die Tonhöhe von hier aus nach oben |
| `velocity` | 0 bis 1, Pegel und Aussteuerung des Bandes |
| `duration` | Wie lange der Knopf gedrückt ist, 0,02 bis 30 s. Das Echo klingt danach weiter |
| `seed` | Startphase des Oszillators, Rate und Phase von Wow und Flutter |
| `bpm` | Tempo 50 bis 200, Vorgabe 75. Die Echozeit ist eine punktierte Achtel |
| `lfo` | `square` (zwei Töne), `triangle`, `saw` (steigend) oder `saw-down` (fallend). Ohne Angabe die Vorgabe des Presets |
| `rate` | LFO-Rate in Hz, 0,05 bis 30 |
| `depth` | LFO-Tiefe in Halbtönen über dem Grundton, 0 bis 36 |
| `feedback` | Rückkopplung des Echos, 0 bis 0,95 |

Ergebnis ist `[left, right]` als `Float64Array`.

## Signalfluss

```
LFO -> RC-Glättung -> exponentieller VCO (Rechteck oder Dreieck, 4x, PolyBLEP)
  -> Dezimation -> Klang-Tiefpass -> Tastung
  -> Bandecho: Aufnahmekopf <- Sättigung <- (Hochpass <- Bandverluste <- Wiedergabekopf A)
  -> links: trocken + Kopf A, rechts: trocken + Kopf B (1,5-fache Zeit) -> Ausgang
```

### Sirenenbox

Der LFO läuft frei mit `rate` und startet bei jedem Druck auf den Knopf am Grundton. Alle Formen
liefern Werte zwischen 0 und 1, die Steuerspannung in Halbtönen ist `depth · LFO`. Ein
RC-Glied mit 2 bis 10 ms glättet sie, so springt der Zweiton der Rechteckform nicht hart. Der VCO
ist exponentiell:

```
f(t) = f0 · 2^(cv(t) / 12)
```

Das Rechteck ist mit PolyBLEP band-begrenzt. Für das Dreieck integriert ein leckender Integrator
(Eckfrequenz 4 Hz) das Rechteck, die Amplitude bleibt dabei über die Tonhöhe gleich. Der Oszillator
läuft mit 192 kHz, weil die Sirene mit großer Tiefe bis weit über 8 kHz steigen kann. Danach folgen
ein Tiefpass zweiter Ordnung bei 3,2 bis 5 kHz und eine Tastung mit 3 ms Anstieg und 12 ms
Abfall.

### Bandecho

Ein Ringpuffer ist das Band, ein Aufnahmekopf schreibt, zwei Wiedergabeköpfe lesen mit
Hermite-Interpolation:

```
Kopf A: t − (T + w(t)),   Kopf B: t − (1,5 T + w(t)),   T = 0,75 · 60 / bpm
w(t) = 0,8 ms · sin(2π f_wow t) + 14 µs · sin(2π f_flutter t)
```

`f_wow` liegt bei 0,55 bis 0,75 Hz, `f_flutter` bei 6,5 bis 7,5 Hz. Die Amplituden sind so
gewählt, dass die Bandgeschwindigkeit und damit die Tonhöhe der Wiederholungen um etwa 0,3 % (Wow)
und 0,06 % (Flutter) schwankt. In der Rückkopplung von Kopf A liegen die Verluste von Kopfspalt und
Band (zwei Tiefpässe erster Ordnung bei 3,2 und 5,2 kHz), ein Koppelkondensator (Hochpass 110 Hz)
und die Sättigung des Bandes:

```
Band[n] = tanh(k · (x[n] + feedback · rück[n])) / k,   k = 0,9 + 0,8 · velocity
```

Jede Wiederholung verliert also Höhen und Bass, und laute Wiederholungen werden weich begrenzt. So
bleibt das Echo auch bei 0,95 Rückkopplung beschränkt. Kopf A geht links, Kopf B mit eigenem
Verlust-Tiefpass rechts in die Mischung, der trockene Ton liegt in der Mitte.

Das Echo klingt aus, bis die Rückkopplung die Wiederholungen um 40 dB abgesenkt hat, höchstens
8 s lang. Die letzten 0,3 s blenden mit einem Halbkosinus aus.

## Presets

| Preset | Welle | LFO | Rate | Tiefe | Rückkopplung |
| --- | --- | --- | --- | --- | --- |
| `classic` | Rechteck | Dreieck | 2,6 Hz | 7 Halbtöne | 0,55 |
| `alarm` | Rechteck | Rechteck | 2,2 Hz | 5 Halbtöne | 0,5 |
| `whoop` | Dreieck | Sägezahn steigend | 0,9 Hz | 12 Halbtöne | 0,62 |
| `laser` | Rechteck | Sägezahn fallend | 7 Hz | 24 Halbtöne | 0,68 |
| `trill` | Dreieck | Rechteck | 11 Hz | 2 Halbtöne | 0,45 |

## Messungen

Grundton ohne Modulation (`depth: 0`, `feedback: 0`), MIDI 36 bis 91, alle Presets: höchstens
0,8 Cent Abweichung. Spitzen bei Velocity 1 zwischen −7 und −3 dBFS, unabhängig von der
Rückkopplung.

## Demo

`node demos/dub-siren.mjs` schreibt `out/dub-siren.wav`: Sirenenrufe mit 75 BPM, jedes Preset
einmal mit Platz für sein Echo, zum Schluss ein steigender Ruf mit 0,9 Rückkopplung.

## Quellen

- J. O. Smith: Physical Audio Signal Processing, Kapitel Delay Effects und Interpolated Delay
  Lines. 2010.
- U. Zölzer (Hrsg.): DAFX: Digital Audio Effects, 2. Auflage, Wiley 2011, Kapitel zu
  Verzögerungseffekten.
- V. Välimäki, A. Huovilainen: Antialiasing Oscillators in Subtractive Synthesis. IEEE Signal
  Processing Magazine 24(2), 2007.

Der Code ist eigenständig geschrieben. Aus den Quellen stammen nur Verfahren, kein Code.
