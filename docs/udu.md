# Udu (Tontrommel)

Eine nigerianische Gefäßtrommel aus gebranntem Ton mit seitlicher Öffnung. Ein Schlag wird aus der
Luftresonanz im Gefäß (Helmholtz-Resonator mit gleitender Tonhöhe), festen Moden der Tonwand und
einem kurzen Rauschimpuls für Hand und Luftstoß gerechnet. Kein Sample.

Datei: `instruments/udu.mjs`. Mitbenutzt werden `SR` und `rng` aus `lib/audio.mjs`. Ein eigenes
Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/udu.mjs';
// meta.voices: ['bass', 'side', 'slap', 'pitchBend', 'finger', 'rim']
const [left, right] = render({ voice: 'bass', velocity: 0.8, seed: 1 }); // zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge | `bass` | Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke: Pegel, Obertöne, Helligkeit, Tonhöhenverlauf |
| `seed` | Zahl, wird abgerundet | 1 | Größe des Gefäßes (±3 %) und Rauschen |

Werte außerhalb der Bereiche werden begrenzt. Eine nicht endliche `velocity` oder ein unbekannter
Schlag fallen still auf den Standard zurück. Keine Stimmung, keine Haltedauer, die Länge ist je
Schlag fest. Gleicher Seed, gleiche Samples.

## Luft im Gefäß

Der Bauch mit der seitlichen Öffnung ist ein Helmholtz-Resonator. Schlägt die Hand auf das Loch,
sinkt seine Frequenz von h_Start auf h_Ende:

```
f_H(t) = j · (h_Ende + (h_Start − h_Ende) · e^(−t / τ_sweep) · (0,82 + 0,36 · velocity)
              + 4,2 Hz · sin(2π · 3,1 Hz · t) · e^(−2,2 t))
```

j ist ein fester Faktor zwischen 0,97 und 1,03 aus dem Seed. Der Sinusterm ist ein leichtes
Schwanken der Luft, das nach etwa einer halben Sekunde abklingt. Beim `pitchBend` hebt die Hand ab
140 ms vom Loch ab, die Frequenz steigt dann mit einem Kosinusverlauf über 280 ms um 56 Hz.

Zwei Oszillatoren laufen auf f_H und 1,008 · f_H (Pegel 0,76 und 0,24). Der erste hat eine zweite
und dritte Harmonische, die mit der Schlagstärke lauter werden (0,04 + 0,34 · velocity^1,6 und
0,01 + 0,14 · velocity^1,9) und schneller abklingen. Die Hüllkurve ist e^(−t / τ_H), mit einer
Kosinusflanke über 2,2 ms − 1,2 ms · velocity.

## Tonwand und Hand

Sechs Moden der Tonwand, alle mit j skaliert und leicht im Stereobild verteilt:

| Frequenz | 340 Hz | 344 Hz | 615 Hz | 1120 Hz | 1940 Hz | 3080 Hz |
| --- | --- | --- | --- | --- | --- | --- |
| Amplitude | 0,42 | 0,22 | 0,48 | 0,42 | 0,34 | 0,24 |
| Zeitkonstante | 95 ms | 85 ms | 72 ms | 48 ms | 32 ms | 18 ms |

Ab der dritten Mode wächst die Amplitude mit der Schlagstärke. Die beiden tiefsten bilden ein
Dublett, ihre Schwebung gibt den hohlen Klang.

In den ersten 340 Samples (7 ms) kommen der Handschlag (Bandpass bei f_Slap · (0,75 + 0,55 · velocity),
Zeitkonstante 3,8 ms) und ein Luftstoß (Bandpass 280 Hz + 180 Hz · velocity) dazu.

## Schläge

| Schlag | h_Start | h_Ende | τ_sweep | τ_H | Luftpegel | Tonwand | Hand: Pegel, f_Slap | Länge |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `bass` | 174 Hz | 78 Hz | 82 ms | 0,25 s | 1,0 | 0,26 | 0,38, 650 Hz | 0,95 s |
| `side` | 152 Hz | 112 Hz | 32 ms | 0,18 s | 0,92 | 0,38 | 0,42, 920 Hz | 0,75 s |
| `slap` | 195 Hz | 128 Hz | 18 ms | 0,085 s | 0,48 | 0,85 | 1,05, 1850 Hz | 0,45 s |
| `pitchBend` | 175 Hz | 82 Hz | 42 ms | 0,30 s | 1,0 | 0,24 | 0,35, 680 Hz | 1,05 s |
| `finger` | 148 Hz | 125 Hz | 25 ms | 0,11 s | 0,32 | 1,0 | 0,65, 2300 Hz | 0,42 s |
| `rim` | 165 Hz | 145 Hz | 18 ms | 0,075 s | 0,20 | 1,15 | 0,95, 3100 Hz | 0,36 s |

## Ausgang

Luft (0,85), Tonwand und Hand werden mit 0,04 + 0,96 · velocity^1,55 skaliert. Danach eine
Resonanz des Gefäßes bei 420 Hz (links, +2,8 dB) und 445 Hz (rechts, +2,6 dB), ein Tiefpass bei
900 Hz + 5,2 kHz · velocity^1,5 (0,75 bis 8,8 kHz, rechts 4 % höher) und ein Hochpass bei 38 Hz. Drei
frühe Reflexionen je Seite (8, 17, 29 ms links, 10, 21, 33 ms rechts), dann ein fester Pegel je
Schlag (0,70 bis 0,78), eine weiche Begrenzung über 0,84 auf höchstens 0,91 und eine Ausblendung
über 30 ms.

## Messwerte

Jeder Schlag, velocity 0,3 und 1, Seeds 1 bis 3:

| Schlag | lautester Fall bei velocity 1 | bei velocity 0,3 | größter Sprung / Spitze |
| --- | --- | --- | --- |
| `bass` | −2,0 dBFS | −18,2 dBFS | 0,07 |
| `side` | −2,0 dBFS | −17,8 dBFS | 0,07 |
| `slap` | −2,2 dBFS | −18,9 dBFS | 0,16 |
| `pitchBend` | −1,0 dBFS | −17,8 dBFS | 0,06 |
| `finger` | −1,8 dBFS | −19,7 dBFS | 0,16 |
| `rim` | −1,1 dBFS | −20,3 dBFS | 0,18 |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 3·10⁻⁶ der Spitze.
Rechenzeit je Schlag höchstens etwa 40 ms.

## Grenzen

* Die Luftresonanz ist ein Oszillator mit vorgegebenem Frequenzverlauf, kein Resonator, der vom
  Schlag angeregt wird. Wie weit die Hand das Loch schließt, ist im Schlag fest eingestellt.
* Die Tonwand ist ein fester Satz Moden, die Lage des Schlags auf dem Gefäß ändert ihn nicht.
* `side` und `slap` erzeugen ihre Zufallszahlen aus demselben Startwert (gleicher
  Anfangsbuchstabe, gleiche Länge des Namens). Bei gleichem Seed haben beide dieselbe Größe des
  Gefäßes.

## Quellen

Im Code sind keine Quellen angegeben.
