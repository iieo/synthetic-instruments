# Honky-Tonk-Klavier

Ein altes, verstimmtes Saloonklavier. Es nutzt das Hammer- und Saitenmodell des Konzertflügels
(`docs/piano.md`), aber als Pianino mit kürzeren, steiferen Saiten, harten Hämmern und Chorsaiten,
die um mehrere Cent auseinanderliegen. Kein Sample.

Datei: `instruments/honky-tonk.mjs`. Mitbenutzt werden aus `instruments/piano/` die Kennwerte
(`params.mjs`), der Hammer (`hammer.mjs`), die Kopplung der Chorsaiten (`unison.mjs`) und der
Resonanzboden (`soundboard.mjs`), dazu `biquad` aus `instruments/drums/dsp.mjs` und `noiseBurst` aus
`instruments/harpsichord/board.mjs`. Demo: `node demos/honky-tonk.mjs` schreibt
`out/honky-tonk.wav`.

## Schnittstelle

```js
import { render } from './instruments/honky-tonk.mjs';
render({ midi: 60, velocity: 0.8, duration: 0.5, preset: 'saloon', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 21 bis 105 (A0 bis A7), Standard 60 | Taste, 85 Tasten wie bei alten Pianinos |
| `velocity` | 0,01 bis 1, Standard 0,8 | Anschlag. Hammergeschwindigkeit 0,3 + 4,7 · velocity^1,7 m/s |
| `duration` | 0 bis 20 s, Standard 1 | Haltedauer. Ab MIDI 90 gibt es keine Dämpfer |
| `preset` | `saloon`, `barrelhouse`, `tack`, `upright` | Zustand des Instruments |
| `seed` | beliebige Zahl | Anschlagstelle, kleine Streuung der Saiten, Polarisation |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird gerundet. NaN, unendliche
Werte, Text statt einer Zahl und unbekannte Presets werfen einen Fehler. Gleicher Seed, gleiche
Samples.

## Vom Flügel zum Pianino

Ausgangspunkt sind die tastenabhängigen Kennwerte des Flügels. Geändert wird:

| Größe | Flügel | Honky-Tonk |
| --- | --- | --- |
| Saitenlänge L | wie in `piano/params.mjs` | × 0,72 (Pianino) |
| Inharmonizität B | wie dort | × 1,5 |
| Stimmung | gestreckt nach Railsback | gleichstufig, A = 440 Hz für die Mitte jedes Chors |
| T60 des Grundtons | wie dort | × 0,55, kleinerer Boden |
| Hammermasse | wie dort | × 0,85 |
| Filzsteifigkeit K | wie dort | × 1,6 bis × 14 je Preset |
| Filzexponent p | 2,2 bis 3,1 | 1,9 bis 2,6 je Preset |
| Abstrahlung | Boden des Flügels | zusätzlich 1 / √(1 + (75 Hz / f)²), der kleine Boden strahlt den Bass schlechter ab |

Teiltöne f_n = n f₀ √(1 + B n²) bis 16 kHz, f₀ = f_Taste / √(1 + B), damit der erste Teilton der
Saitenmitte auf der Stimmung liegt. Der Hammer ist das nichtlineare Filzmodell F = K δ^p mit
achtfacher Abtastrate aus `piano/hammer.mjs`. Ein härterer Filz macht den Kontakt kürzer und den
Klang heller. Beim `tack` wird K im obersten Diskant (über MIDI 80) zurückgenommen, sonst wird der
Anschlag dort schrill.

## Verstimmte Chöre

Das Kennzeichen eines Honky-Tonk-Klaviers: Die zwei oder drei Saiten einer Taste sind gegeneinander
verstimmt. Jede Taste bekommt ein festes Muster aus Rohwerten zwischen 0,55 und 1 (außen) und um 0
(Mitte), der Mittelwert wird abgezogen und mit der halben Spreizung S des Presets multipliziert:

```
Δc_k = (r_k − mean(r)) · S / 2   [Cent],   Σ Δc_k = 0
```

Das Muster gehört zur Taste, nicht zum Seed. Das Klavier ist also jedes Mal gleich verstimmt, und
die Mitte jedes Chors liegt auf der gleichstufigen Stimmung. Der Seed legt nur ±0,3 Cent Streuung
darüber. Die Saiten koppeln über den Steg wie beim Flügel (Weinreich, `unison.mjs`). Bei so großer
Verstimmung wirkt die Kopplung kaum, jede Saite schwingt fast für sich, und man hört die Schwebung
deutlich: bei C4 und 12 Cent Spreizung etwa 1,5 Hz.

## Presets

| Preset | Spreizung S | Filz K | p | Höhen | Klang |
| --- | --- | --- | --- | --- | --- |
| `saloon` | 12 Cent | × 3 | 2,4 | +1,5 dB | das typische Saloonklavier |
| `barrelhouse` | 24 Cent | × 5 | 2,3 | +3 dB | stark verstimmt und hart |
| `tack` | 8 Cent | × 14 | 1,9 | +4 dB | Reißnägel in den Hammerköpfen: metallischer Anschlag und Klick (1,5 ms Rauschen, 2,5 bis 11 kHz) |
| `upright` | 3,5 Cent | × 1,6 | 2,6 | 0 | ein gepflegtes Pianino zum Vergleich |

Alle Presets: Kasten mit +2 dB bei 520 Hz, Hochpass 35 Hz. Geräusche: Taste auf der Leiste
(10 ms, 60 bis 700 Hz) und der Dämpfer beim Loslassen (15 ms, 100 Hz bis 1,5 kHz).

## Messwerte

Tonhöhe: Bei 5 s langen Noten und einem Fenster über die ganze Dauer lassen sich die einzelnen
Saiten im Spektrum trennen. Ihre Frequenzen liegen innerhalb von 0,5 Cent auf dem Muster, ihr
Mittelwert höchstens 0,35 Cent neben der Stimmung, wo alle Saiten aufgelöst werden (zum Beispiel
`barrelhouse` C4: −10,0, −2,25, +12,25 Cent gemessen, −9,9, −2,2, +12,1 Cent eingestellt). Die
gewollte Verstimmung der einzelnen Saiten erreicht bei `barrelhouse` bis etwa ±12 Cent.

Prüfung über jede dritte Taste, velocity 0,3 und 1, je drei Seeds: lautester Fall −3,5 dBFS
(`saloon`), −4,0 dBFS (`barrelhouse`), −4,1 dBFS (`tack`), −3,6 dBFS (`upright`). Bei velocity 1
liegen alle Tasten zwischen −3 und −14 dBFS. Kein ungültiger Wert, Gleichanteil unter 2·10⁻⁶ der
Spitze. Der größte Sprung von Sample zu Sample ist beim `tack` etwa so groß wie die Spitze: Das ist
der Klick der Reißnägel mit Anteilen bis 11 kHz, sonst unter 0,65.

Rechenzeit: eine 1-Sekunden-Note unter 100 ms auf einer ruhigen Maschine.

## Grenzen

* Gleiche Grenzen wie beim Flügel: keine Phantomteiltöne, kein Pedal, kein Mitschwingen der
  Nachbarsaiten.
* Kein Klappern lockerer Teile in der Mechanik, keine ausgeschlagenen Hämmer mit Doppelanschlag.
* Der Resonanzboden ist der des Flügels mit anderer Abstrahlung, kein gemessenes Pianino.
* Mono, kein Raum.

## Quellen

* G. Weinreich: Coupled piano strings. J. Acoust. Soc. Am. 62 (1977).
* H. A. Conklin: Design and tone in the mechanoacoustic piano. J. Acoust. Soc. Am. 99 und 100 (1996).
* Weitere Quellen des Hammer- und Saitenmodells in `docs/piano.md`.
