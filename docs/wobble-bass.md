# Wobble-Bass

`instruments/wobble-bass.mjs` ist der Bass aus Dubstep, der im Takt auf und zu geht. Zwei leicht
verstimmte Sägezähne mit Rechteckanteil laufen durch einen resonanten Kaskaden-Tiefpass, dessen
Grenzfrequenz ein LFO im Tempo des Songs bewegt. Danach färbt ein asymmetrischer Waveshaper den
Klang, ein Sinus auf dem Grundton bleibt unberührt darunter und trägt den Druck.

Umfang: MIDI 24 bis 60. Ausgabe mono, 48 kHz.

```js
import { render, meta } from './instruments/wobble-bass.mjs';
// meta.presets: ['classic', 'talk', 'growl', 'sub'], meta.rate: ['1/4', '1/8', '1/8T', '1/16']
const x = render({ preset: 'classic', midi: 29, bpm: 140, rate: '1/8', duration: 1.7 });
const y = render({ preset: 'talk', midi: 32, bpm: 140, rate: '1/8T', shape: 'triangle', duration: 0.8 });
```

| Name | Bedeutung |
| --- | --- |
| `preset` | `classic`, `talk`, `growl` oder `sub` |
| `midi` | Tonhöhe 24 bis 60 (C1 bis C4) |
| `velocity` | 0 bis 1, steuert Pegel und Stärke der Sättigung |
| `duration` | Haltezeit in Sekunden, 0,02 bis 30, danach 40 ms Release |
| `seed` | Startphasen der Oszillatoren |
| `bpm` | Tempo 60 bis 200, Vorgabe 140 |
| `rate` | Notenwert des LFO: `'1/4'`, `'1/8'`, `'1/8T'` oder `'1/16'`. Ohne Angabe die Vorgabe des Presets |
| `shape` | Form des LFO: `sine`, `triangle`, `saw` oder `square`. Ohne Angabe die Vorgabe des Presets |

## Signalfluss

```
2 Sägezähne ±Verstimmung mit Rechteckanteil (PolyBLEP, 4x) -> (Phasenmodulation bei growl)
  -> (Vokalfilter bei talk) -> Kaskaden-Tiefpass, Grenzfrequenz vom LFO
  -> asymmetrischer tanh-Waveshaper -> Tiefpass 4. Ordnung -> + Sinus -> VCA
  -> Dezimation -> DC-Blocker -> Ausgang
```

Alles läuft mit 192 kHz und wird am Ende mit einem Kaiser-FIR auf 48 kHz dezimiert.

### Tempo-synchroner LFO

Die LFO-Frequenz folgt aus Tempo und Notenwert:

```
f_LFO = bpm / 60 / Schläge,   Schläge: 1/4 → 1,  1/8 → 0,5,  1/8T → 1/3,  1/16 → 0,25
```

Bei 140 BPM sind das 2,33 Hz, 4,67 Hz, 7 Hz und 9,33 Hz. Der LFO startet mit jeder Note bei null,
jede Note öffnet also aus geschlossenem Filter, wie bei einem LFO mit Key-Sync. Alle vier Formen
liefern Werte zwischen 0 und 1:

```
sine:     ½ − ½ · cos(2π p)
triangle: 2p für p < ½, sonst 2 − 2p
saw:      1 − p          (springt auf, fällt zu)
square:   1 für p < ½, sonst 0
```

Ein Glättungsfilter mit 2,5 ms Zeitkonstante nimmt den Sprüngen von `saw` und `square` die Kante,
sonst knackt das Filter.

### Filter

Ein Tiefpass mit vier Polen in TPT-Form, Rückkopplung ohne Ein-Sample-Verzögerung gelöst,
mit Sättigung am Eingang. Die Grenzfrequenz läuft exponentiell zwischen zwei Werten, die mit der
Tonhöhe mitwandern:

```
fc = (lo + 2 f0) · ((hi + 4 f0) / (lo + 2 f0))^LFO
```

### Vokalfilter (`talk`)

Drei Bandpässe liegen auf den ersten drei Formanten und wandern mit dem LFO von „u“ (320, 800,
2300 Hz) über „o“ (520, 900, 2400 Hz) nach „a“ (760, 1150, 2500 Hz). Das gibt den sprechenden
„Yoy“-Klang. Der Tiefpass danach ist weit offen.

### Phasenmodulation (`growl`)

Bei `growl` moduliert der Sägezahn-Stapel die Phase eines Sinus auf dem Grundton:

```
v = (1 − 0,3 L) · saws + 0,3 L · sin(2π f0 t + 2,2 · L · saws)
```

mit dem LFO-Wert `L`. Weil Träger und Modulator dieselbe Tonhöhe haben, bleiben alle Seitenbänder
harmonisch, der Ton knurrt, ohne zu verstimmen.

### Waveshaper

```
y = (tanh(d · (1,4 x + b)) − tanh(d · b)) / d,   d = drive · (0,6 + 0,6 · velocity)
```

Der Versatz `b` erzeugt gerade Obertöne, die Subtraktion hält den Nullpunkt fest. Ein Tiefpass
vierter Ordnung bei 3 bis 7 kHz nimmt danach die Schärfe.

## Presets

| Preset | LFO | Verstimmung | Filter | Besonderheit |
| --- | --- | --- | --- | --- |
| `classic` | Sinus, 1/8 | ±4,5 Cent | 90 Hz bis 3,6 kHz, Resonanz 0,55 | der Standard-Wobble |
| `talk` | Dreieck, 1/8T | ±3 Cent | Vokalfilter u-o-a | sprechend |
| `growl` | Sägezahn, 1/16 | ±7 Cent | 160 Hz bis 4,5 kHz, Resonanz 0,7 | Phasenmodulation, starke Sättigung |
| `sub` | Sinus, 1/4 | ±2 Cent | 60 bis 900 Hz | viel Sinus, kaum Sättigung |

## Messungen

Mittlere Tonhöhe über 2,7 s, gezählt über Nulldurchgänge nach einem schmalen Bandpass, MIDI 24
bis 60: höchstens 1,2 Cent Abweichung. Spitzen bei Velocity 1 um −5 dBFS, RMS um −12 dBFS für alle
Presets.

## Demo

`node demos/wobble-bass.mjs` schreibt `out/wobble-bass.wav`: acht Phrasen zu zwei Takten in
f-Moll mit 140 BPM, je zwei pro Preset, mit wechselnden Raten von Viertel bis Sechzehntel.

## Quellen

- V. Välimäki, A. Huovilainen: Antialiasing Oscillators in Subtractive Synthesis. IEEE Signal
  Processing Magazine 24(2), 2007.
- V. Zavalishin: The Art of VA Filter Design. 2012, überarbeitet 2018.
- G. Fant: Acoustic Theory of Speech Production. Mouton, 1960 (Formantfrequenzen).

Der Code ist eigenständig geschrieben. Aus den Quellen stammen nur Verfahren, kein Code.
