# Windspiel

Ein Windspiel aus acht gestimmten Aluminiumröhren und ein Stab mit Bar Chimes, ohne Samples
gerechnet. Die Röhren hängen im Kreis um einen hölzernen Klöppel. Darunter hängt ein Segel, das
der Wind hin und her stößt. Der Klöppel ist ein Pendel, das in der Ebene schwingt und an die Röhren
schlägt. Wann und wie stark, folgt aus der Simulation, nicht aus einem Zufallsrhythmus.

```js
import { render } from './instruments/wind-chimes.mjs';
const [left, right] = render({ voice: 'wind', velocity: 0.6, tuning: 'pentatonic', size: 'medium', seed: 2 });
// zwei Float64Array, Stereo, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `breeze`, `wind`, `gust`, `strike`, `bar-up`, `bar-down` | `wind` | Windstärke oder Geste |
| `velocity` | 0,01 bis 1 | 0,8 | Windgeschwindigkeit (`0,9 + 0,3 · velocity` mal Grundwert), Stoß beim Anstoßen, Tempo und Kraft beim Streichen |
| `tuning` | `pentatonic`, `minor-pentatonic`, `hirajoshi` | `pentatonic` | Stimmung der acht Röhren |
| `size` | `small`, `medium`, `large` | `medium` | Röhrendurchmesser und Lage: ab C6, C5 oder C4 |
| `seed` | beliebige Zahl | 1 | Wind, Windrichtung, Schlagstellen, kleine Verstimmung |

`tuning` und `size` gelten nur für die Röhren, die Bar Chimes sind immer gleich. Werte außerhalb
der Bereiche werden begrenzt. Nicht endliche Zahlen, Text statt einer Zahl und unbekannte Werte
werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed heißt gleiche Samples. Ein Klang
dauert höchstens 14 s und blendet über die letzten 1,5 s aus.

Demo: `node demos/wind-chimes.mjs` schreibt `out/wind-chimes.wav` (stereo, 38,5 s). Der Klöppel
wird einmal angestoßen, ein Finger streicht die Bar Chimes abwärts, dann kommen leichter Wind,
stetiger Wind mit den kleinen Röhren und eine Böe. Zum Schluss die großen Röhren in Hirajoshi und
die Bar Chimes aufwärts.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/wind-chimes.mjs` | Röhren, Stäbe, Gesten, Klang, Ausgang |
| `instruments/wind-chimes/clapper.mjs` | Pendel des Klöppels mit Wind und Stößen |

Mitbenutzt werden die Balkenmoden `freeFreeRatios` und `freeFreeShape`, `hertzPulse` und `addMode`
aus `instruments/mallets/core.mjs` und `smoothNoise` aus `instruments/metal/modal.mjs`.

## Röhren als frei schwingende Balken

Eine Röhre hängt an einem Faden und ist an beiden Enden frei. Ihre Biegemoden folgen der
Euler-Bernoulli-Gleichung:

```
f_n = β_n² · k · c / (2π L²),   k = √(r_a² + r_i²) / 2,   c = √(E / ρ)
β_n = 4,730; 7,853; 10,996; 14,137; 17,279
```

Die Obertöne liegen also beim 2,757fachen, 5,404fachen, 8,933fachen und 13,34fachen des
Grundtons, nicht harmonisch. Aluminium: E = 69 GPa, ρ = 2700 kg/m³. Bei einem Windspiel ist der
Grundton die gehörte Tonhöhe. Die Länge folgt aus dem Zielton:

```
L = √(β_1² k c / (2π f_1))
```

| Größe | Rohr außen, Wand | Grundton | Längen |
| --- | --- | --- | --- |
| `small` | 12,7 mm, 0,9 mm | C6 | 27 bis 17 cm |
| `medium` | 25,4 mm, 1,5 mm | C5 | 54 bis 34 cm |
| `large` | 38,1 mm, 1,65 mm | C4 | 94 bis 59 cm |

Die Röhren hängen bei 22,4 % ihrer Länge, im Knoten der Grundmode. Deshalb klingt die Grundmode
lang. Jede andere Mode bewegt sich am Aufhängepunkt und verliert dort Energie:

```
T60_n = T60_1 / (1 + 0,5 n + 1,5 φ_n(0,224)²),   T60_1 = 8 s · (523 Hz / f_1)^0,4
```

Der Klöppel trifft die Röhre nahe der Mitte (50 % ± 8 %), dort, wo die zweite Mode fast einen Knoten
hat. Jede Mode wird mit ihrer Form am Schlagpunkt angeregt, ihre Auslenkung ist `φ_n J / (M ω_n)`
mit der Masse M der Röhre, der Schalldruck folgt der Beschleunigung. Die Abstrahlung eines dünnen
Stabs wächst mit der Frequenz, sie ist mit `√(f_n / f_1)` gewichtet.

Gemessen im Spektrum der Böe (mittlere Röhren, pentatonisch): 523, 587, 786, 881, 1048 und
1172 Hz. In Hirajoshi erscheinen 621 Hz (Es5) und 783 Hz (G5).

## Stimmungen

Acht Töne ab dem Grundton der Größe, in Halbtönen:

| Stimmung | Stufen |
| --- | --- |
| `pentatonic` | 0, 2, 4, 7, 9, 12, 14, 16 (Dur-Pentatonik, C D E G A) |
| `minor-pentatonic` | 0, 3, 5, 7, 10, 12, 15, 17 (Moll-Pentatonik) |
| `hirajoshi` | 0, 2, 3, 7, 8, 12, 14, 15 (japanische Skala) |

Die Röhren hängen nicht der Reihe nach, sondern gemischt im Kreis, wie bei den meisten
Windspielen. Benachbarte Schläge springen deshalb.

## Klöppel und Wind

Der Klöppel ist eine Holzscheibe (Radius 3,5 cm, 50 g) an einem Faden von 40 cm, also ein
ebenes Pendel mit `ω_0 = √(g / l)` (0,79 Hz) und 4 % Dämpfung. Die Röhren stehen auf einem Kreis
mit 3 cm Luft zum Klöppel. Der Wind drückt auf das Segel mit der Widerstandskraft

```
F = ½ ρ C_d A W²,   C_d = 1,2,   A = 120 cm²
```

Ein Segel flattert, deshalb kommt der größte Teil dieser Kraft als Stoß in wechselnder Richtung
(glattes Rauschen auf der Zeitskala der Pendelschwingung, dazu ein schneller Anteil) und nur ein
Drittel als stetiger Druck in Windrichtung. Windgeschwindigkeit und Richtung wandern langsam.
Berührt die Scheibe eine Röhre (Kreis gegen Kreis in der Ebene), prallt sie mit der Stoßzahl 0,5
ab. Der Kontakt ist ein Hertz-Stoß mit Impuls `1,5 · m · v_n` und Kontaktzeit
`0,2 ms · v^(−0,2)`.

| Geste | Wind | Schläge pro Sekunde (velocity 0,01 bis 1) |
| --- | --- | --- |
| `breeze` | 2 m/s, böig | im Mittel 1,2 bis 2,7 |
| `wind` | 2,6 m/s | im Mittel 2,6 bis 5,2 |
| `gust` | schwillt in 5 s von 1,2 auf 5 m/s an und ab | im Höhepunkt 16 bis 30 |
| `strike` | kein Wind, die Hand stößt den Klöppel mit `0,18 + 0,45 · velocity` m/s an | 1 bis 6 Schläge |

Nach 7 s (Böe 6 s) lässt der Wind innerhalb einer Sekunde nach, der Klöppel pendelt aus, die
Röhren klingen weiter. Die Röhren selbst schwingen im Wind nicht mit, und sie schlagen nicht
gegeneinander.

## Bar Chimes

28 Vollstäbe aus Aluminium mit 10 mm Durchmesser, von 24 auf 7,5 cm gleichmäßig kürzer, an einem
Ende aufgehängt. Für einen Vollstab ist k = r/2, die Grundtöne liegen zwischen 780 Hz und 8 kHz.
Ein Finger streicht in `1,5 − 0,9 · velocity` s über alle Stäbe und trifft sie nahe dem unteren
Ende. Jeder Stab schwingt danach aus und stößt zwei bis drei Mal an seine Nachbarn, immer
schwächer. Das gibt das lange Glitzern nach dem Glissando. T60 = 3,2 s · √(1500 Hz / f_1).

## Stereo

Jede Röhre bekommt ihre Lage im Kreis als Position im Stereobild (`0,75 · sin` des Winkels), die
Bar Chimes liegen von links (lang) nach rechts (kurz).

## Ausgang und Pegel

Hochpass 60 Hz, Tiefpass 16 kHz, Ausblendung 1,5 s, erstes und letztes Sample exakt null. Feste
Verstärkung, die drei Größen sind auf gleichen Pegel getrimmt. Lautester Wert über vier Seeds,
mittlere Röhren:

| Geste | velocity 0,2 | velocity 1 |
| --- | --- | --- |
| `breeze` | −15,6 dBFS | −12,3 dBFS |
| `wind` | −11,1 | −7,1 |
| `gust` | −11,5 | −3,6 |
| `strike` | −16,8 | −5,9 |
| `bar-up` | −23,6 | −9,4 |
| `bar-down` | −23,2 | −9,9 |

Über zehn Seeds und alle Größen liegt der lauteste Wert bei etwa −3 dBFS (Anstoßen, kleine
Röhren). Rechenzeit: 0,1 bis 0,5 s für 6 bis 14 s Klang.

## Quellen

* N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Biegemoden freier
  Stäbe, Röhrenglocken.
* T. D. Rossing (2000): Science of Percussion Instruments. Windspiele und Röhrenglocken.
