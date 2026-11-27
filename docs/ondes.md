# Ondes Martenot

`instruments/ondes.mjs` ist das elektronische Instrument aus dem Jahr 1928. Den Ton erzeugen zwei
Hochfrequenz-Röhrenoszillatoren, deren Differenz hörbar wird (Schwebungsprinzip). Gespielt wird
mit der rechten Hand an einem Ring, der an einem Draht vor der Tastatur hängt und stufenlose
Glissandi erlaubt, die linke Hand drückt die Touche, eine druckempfindliche Taste für die
Lautstärke. Hörbar wird das Instrument über eigene Lautsprecher, und die sind hier die Presets:
der normale Principal, der Métallique, dessen Schwingspule einen Gong antreibt, und die Palme mit
zwölf mitschwingenden Saiten.

Umfang: MIDI 24 bis 96. Ausgabe mono, 48 kHz.

```js
import { render, meta } from './instruments/ondes.mjs';
// meta.presets: ['principal', 'metallique', 'palme'], meta.timbre: ['onde', 'creux', 'gambe', 'nasillard']
const x = render({ preset: 'palme', midi: 76, duration: 3, glissando: -12, glide: 0.9 });
const y = render({ preset: 'metallique', midi: 64, timbre: 'onde', vibrato: 0.2, duration: 2 });
```

| Name | Bedeutung |
| --- | --- |
| `preset` | Lautsprecher: `principal`, `metallique` oder `palme` |
| `midi` | Zielton 24 bis 96, auch gebrochene Werte |
| `velocity` | Druck auf die Touche, 0 bis 1: wie schnell und wie weit der Ton aufgeht |
| `duration` | Haltezeit in Sekunden, 0,02 bis 30 |
| `seed` | Phase der Schwebung, Rate und Phase des Vibratos, Wandern des Rings |
| `timbre` | Klangfarben-Schalter: `onde`, `creux`, `gambe` oder `nasillard`. Ohne Angabe die Vorgabe des Presets |
| `vibrato` | Tiefe des Fingervibratos am Ring in Halbtönen, 0 bis 1. Ohne Angabe die Vorgabe des Presets |
| `glissando` | Der Ring startet so viele Halbtöne vom Zielton entfernt (−36 bis 36) und gleitet hin |
| `glide` | Dauer des Ring-Glissandos in Sekunden, Vorgabe 0,15 |

## Signalfluss

```
Ring: Glissando + Fingervibrato -> zwei HF-Oszillatoren, gekoppelt -> Hüllkurvendetektor (Schwebung)
  -> Röhrenstufe (Klangfarbe) x Touche -> Dezimation 4x -> Klangfarbenfilter
  -> Lautsprecher: Principal | Métallique (Gong) | Palme (12 Saiten) -> Ausgang
```

### Schwebungsoszillator

Zwei Oszillatoren im Bereich von hundert Kilohertz laufen um die Tonfrequenz auseinander. Ihre
Summe geht auf einen Hüllkurvendetektor, der die Differenz hörbar macht. Für die Phasendifferenz
`φ` gilt die Gleichung von Adler für schwach gekoppelte Oszillatoren:

```
dφ/dt = Δω − K · sin φ,   e = sqrt(1 + r² + 2r · cos φ)
```

Das Modell teilt diesen Teil mit dem Theremin (`instruments/theremin/heterodyne.mjs`), mit sehr
schwacher Kopplung (`κ = 0,05`) und kleinem Amplitudenverhältnis (`r = 0,22`). So kommt aus dem
Detektor ein fast reiner Sinus. Die Ondes Martenot formt ihre Klangfarben erst danach.

### Ring und Touche

Der Ring folgt dem Zielton mit einer Zeitkonstante von `glide / 3`. Nach 0,25 s blendet über
0,45 s das Fingervibrato ein, ein Sinus mit 5,3 bis 6,1 Hz und der Tiefe `vibrato`, dazu ein
langsames Wandern von wenigen Cent.

Die Touche steuert die Lautstärke über eine Hüllkurve erster Ordnung:

```
τ_attack = 0,13 s − 0,11 s · velocity,   Pegel = 0,3 + 0,7 · velocity
```

Leichter Druck lässt den Ton also langsam anschwellen, kräftiger Druck setzt ihn in 20 ms ein.
Solange die Taste gehalten wird, wächst der Pegel noch um 6 %. Nach dem Loslassen fällt er mit
einer Zeitkonstante von 22 ms.

### Klangfarben

Hinter dem Detektor sitzt eine Röhrenstufe mit unsymmetrischer Kennlinie:

```
T(x) = tanh(d · (1 + a) · x) / (1 + a)          für x > 0
       tanh(d · (1 − a/2) · x) / (1 − a/2)      für x ≤ 0
y = T(x) / tanh(d)
```

| Klangfarbe | Aussteuerung `d` | Asymmetrie `a` | Filter danach |
| --- | --- | --- | --- |
| `onde` | 0,6 | 0,35 | Tiefpass 4 kHz. Fast reiner Sinus |
| `creux` | 3,2 | 0 | Tiefpass 3,2 kHz. Symmetrisch begrenzt, nur ungerade Obertöne, hohl |
| `gambe` | 4,5 | 0,8 | Tiefpass 6,5 kHz, Anhebung um 1,8 kHz. Alle Obertöne, streichend |
| `nasillard` | 4 | 0,6 | Hochpass 300 Hz, Resonanzen bei 1,25 und 2,7 kHz. Näselnd |

Die Röhrenstufe läuft mit 192 kHz, damit die Obertöne der starken Aussteuerung nicht in den
Hörbereich zurückspiegeln.

### Lautsprecher

**Principal.** Ein Lautsprecher mit Papiermembran im geschlossenen Gehäuse: Hochpass 75 Hz, eine
Gehäuseresonanz bei 140 Hz, eine Anhebung bei 2,4 kHz durch Partialschwingungen der Membran und ein
Tiefpass bei 6 kHz.

**Métallique.** Die Schwingspule treibt statt einer Membran einen Gong. Hörbar ist die Antwort des
Gongs, gerechnet als Bank aus 53 Zweipol-Resonatoren bis 12 kHz:

```
f_k = 155 Hz · (1 + 0,55 k)^1,28 · (1 ± 2 %),   T60_k = 0,45 s / (1 + f_k / 3000 Hz)
y_k[n] = b0 · (x[n] − x[n−2]) + 2 r_k cos(ω_k) · y_k[n−1] − r_k² · y_k[n−2]
```

Die Moden liegen unharmonisch und sind für jede Note dieselben, der Gong ist ein festes Objekt.
Hinzu kommt ein kleiner Anteil, den die dünne Platte direkt abstrahlt. Jeder Ton wird so nach dem
Raster der Moden gefärbt. Liegt ein Oberton nahe an einer Mode, klingt er metallisch auf, und das
Vibrato schiebt die Obertöne ständig über die Moden. Der Gong klingt nach dem Loslassen bis zu
0,8 s nach.

**Palme.** Die Schwingspule sitzt auf einem Resonanzboden, über den zwölf Saiten gespannt sind,
chromatisch von C3 bis H3 gestimmt. Jede Saite ist eine Verzögerungsleitung mit Rückkopplung und
einem dämpfenden Tiefpass in der Schleife:

```
y[n] = 0,06 · x[n] + g · LP(y[n − D]),   D = fs / f_Saite,   g = 10^(−3 D / (1,8 s · fs))
```

Trifft der Ton oder einer seiner Obertöne eine Saite, schwingt sie mit und klingt bis zu 2,4 s
nach. Weil alle zwölf Tonklassen da sind, findet jede Note eine Saite. Das Vibrato lässt die
Resonanz an- und abschwellen, das gibt den schimmernden Hof um den Ton.

## Presets

| Preset | Lautsprecher | Klangfarbe | Vibrato |
| --- | --- | --- | --- |
| `principal` | Principal | `gambe` | 0,18 Halbtöne |
| `metallique` | Gong | `onde` | 0,12 Halbtöne |
| `palme` | 12 Saiten | `creux` | 0,15 Halbtöne |

## Messungen

Grundton ohne Vibrato, MIDI 24 bis 91, alle Presets: unter 0,1 Cent. Mit Vibrato liegt die
mittlere Frequenz über 3,4 s (Nulldurchgänge) innerhalb von 0,1 Cent. Spitzen bei Velocity 1 und
mittlerer Lage zwischen −7 und −2 dBFS, der Gong färbt je nach Note unterschiedlich stark.

## Demo

`node demos/ondes.mjs` schreibt `out/ondes.wav`: eine Melodie in e-Moll mit 60 BPM, dreimal
gespielt, je einmal pro Lautsprecher und mit passender Klangfarbe. Einige Töne kommen per
Ring-Glissando, der letzte gleitet eine Oktave hinauf.

## Quellen

- R. Adler: A Study of Locking Phenomena in Oscillators. Proceedings of the IRE 34(6), 1946.
- J. Loriod: Technique de l'onde électronique, type Martenot. Leduc, 1987.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. Springer, 1998
  (Plattenmoden).
- K. Karplus, A. Strong: Digital Synthesis of Plucked-String and Drum Timbres. Computer Music
  Journal 7(2), 1983.

Der Code ist eigenständig geschrieben. Aus den Quellen stammen nur Verfahren, kein Code.
