# Duduk

Ein armenisches Doppelrohrblattinstrument mit dunklem, weichem Ton. Im Modell ist das Rohrblatt eine
Summe von bis zu zwölf Harmonischen mit Betonung der ungeraden, weich gesättigt und durch zwei breite
Formanten gefiltert. Dazu Einschleifen in den Ton, Vibrato und Atemschwankung. Kein Sample.

Datei: `instruments/duduk.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt
es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/duduk.mjs';
// meta.presets: ['velvet', 'mournful', 'vibrato'], meta.range: [50, 77]
render({ midi: 64, velocity: 0.8, duration: 1.5, preset: 'velvet', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 50 bis 77 (D3 bis F5), Standard 64 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasdruck: Pegel, Helligkeit, Einsatz |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer. Danach 0,105 s Ausklang und 0,2 s Rest |
| `preset` | `velvet`, `mournful`, `vibrato`, Standard `velvet` | Klangfarbe und Ausdruck |
| `seed` | ganze Zahl, Standard 1 | Vibratotempo, Atem, Wandern, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt. Geprüft wird sonst nichts: NaN als `midi` ergibt
nicht endliche Samples, eine unendliche `duration` wirft einen RangeError beim Anlegen des Puffers.
Ein unbekanntes Preset fällt still auf `velvet` zurück. Das Preset geht nicht in den Seed ein, alle
Presets nutzen bei gleichem Seed dieselben Zufallsfolgen. Gleiche Parameter ergeben dieselben
Samples.

## Rohrblatt

Die Harmonischen werden mit der Chebyshev-Rekursion sin(h φ) = 2 cos φ · sin((h−1) φ) − sin((h−2) φ)
erzeugt, bis h = 12 oder 0,42 · fs:

```
sig  = 1,15 · sin φ + Σ_h d_h · w_h · sin(h φ)
d_2  = 0,92 · b,   d_(h+1) = d_h · (0,56 + 0,25 · v),   w_h = 1,18 (ungerade) bzw. 0,84 (gerade)
b    = (0,12 + 0,88 · v^1,8) · (0,42 + 0,58 · bloom)
reed = tanh(0,46 · sig · drive),   drive = (Basis + Spanne · v^1,8) · (0,4 + 0,6 · bloom) · Modulation
```

v ist velocity. bloom steigt als Smoothstep über die Bloom-Zeit des Presets mal (1,15 − 0,25 v).
Dazu ein Luftgeräusch des Rohrblatts, Rauschen zwischen Hochpass 350 Hz und Tiefpass 1800 Hz, Pegel
0,025 · (0,5 + 0,5 v) plus 0,11 · e^(−t / 30 ms) im Einsatz.

## Tonhöhe und Ausdruck

* Einschleifen: Der Ton beginnt um den Wert des Presets in Cent zu tief und erreicht die Tonhöhe mit
  der Zeitkonstante 32 ms.
* Vibrato in Cent mit dem Tempo des Presets (±0,15 Hz je Seed), ab min(0,24 s, 22 % der Dauer) über
  0,34 s eingeblendet, nach dem Ende der Haltedauer aus. Es bewegt auch Pegel (±13 %), Sättigung und
  Filter.
* Langsames Wandern der Tonhöhe um etwa ±2 Cent und des Drucks.
* Atem: Pegelschwankung von ±5,5 % mit 1,25 bis 1,65 Hz.
* Einsatz als Smoothstep über 36 ms + 20 ms · (1 − v), Ausklang als Kosinus über 0,105 s.

## Filter

Zwei Formanten als Glockenfilter (Q 1,25 und 1,65), eine Absenkung um 5,5 dB bei 2400 Hz (Q 0,9), ein
Tiefpass, der mit Blasdruck, bloom und Vibrato wandert (f₀ · (unten + (oben − unten) · v^1,8 ·
(0,38 + 0,62 · bloom)), 220 bis 4800 Hz, alle 32 Samples nachgeführt), ein einpoliger Tiefpass bei
2400 Hz und ein Hochpass bei 65 Hz. Pegel (0,04 + 0,96 · v^0,72) · Faktor des Presets ·
(330 Hz / f₀)^0,2.

| Preset | Formant 1 | Formant 2 | Tiefpass unten / oben (· f₀) | Druck Basis / Spanne | Einschleifen | Vibrato | Tempo | Bloom | Faktor |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `velvet` | 450 Hz, +5 dB | 1100 Hz, +4 dB | 0,95 / 4,4 | 0,72 / 2,35 | −14 Cent | 12 Cent | 4,5 Hz | 0,13 s | 0,135 |
| `mournful` | 430 Hz, +5,5 dB | 1020 Hz, +3,4 dB | 0,90 / 3,8 | 0,65 / 2,10 | −32 Cent | 15 Cent | 4,2 Hz | 0,165 s | 0,14 |
| `vibrato` | 470 Hz, +4,8 dB | 1160 Hz, +4,4 dB | 1,00 / 4,8 | 0,78 / 2,55 | −18 Cent | 22 Cent | 4,9 Hz | 0,12 s | 0,13 |

## Raum und Ausgang

Frühe Reflexionen bei 12, 23, 36 und 51 ms mit den Faktoren 0,52, −0,38, 0,30 und −0,24, gefiltert
bei 1850 Hz, Anteil 0,2. Über 0,82 wird weich begrenzt (höchstens 0,92). Einblenden über 32 Samples,
Ausblenden über 16 ms.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Rechenzeit |
| --- | --- | --- | --- | --- |
| `velvet` | −8,1 dBFS | −15,6 dBFS | 0,17 | höchstens 35 ms |
| `mournful` | −7,9 dBFS | −15,6 dBFS | 0,15 | höchstens 29 ms |
| `vibrato` | −8,7 dBFS | −15,8 dBFS | 0,17 | höchstens 25 ms |

Kein ungültiger Wert bei gültigen Eingaben, erstes und letztes Sample sind 0, der Gleichanteil liegt
unter 10⁻⁵. Bei velocity 1 liegen die Spitzen über den Umfang rund 7,5 dB auseinander.

## Grenzen

* Keine Eingabeprüfung für nicht endliche Werte, siehe Schnittstelle.
* Kein Modell von Rohrblatt und Bohrung, das Spektrum ist eine feste Formel.
* Alle drei Presets haben Vibrato. `vibrato` hat nur das weiteste und schnellste.

## Quellen

Der Code nennt keine Quellen.
