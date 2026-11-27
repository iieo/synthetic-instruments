# Regenmacher

Ein Regenmacher aus einem getrockneten Kaktusstamm, ohne Samples gerechnet. Das Holzskelett ist
1 m lang und innen 5 cm weit, quer hindurch stecken Dornen in einer Spirale, und drinnen liegen
ein paar hundert Steinchen. Wird der Stab gekippt, rieseln sie an den Dornen vorbei nach unten.
Jedes Steinchen wird einzeln simuliert. Das Rauschen ist die Summe aus tausenden kleiner Stöße,
kein gefiltertes Rauschen.

```js
import { render } from './instruments/rainstick.mjs';
const [left, right] = render({ voice: 'tilt-long', velocity: 0.6, fill: 'full', seed: 3 });
// zwei Float64Array, Stereo, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `tilt-short`, `tilt-long`, `shake` | `tilt-short` | Geste |
| `velocity` | 0,01 bis 1 | 0,8 | Neigung und Schwung beim Kippen, Weite und Härte beim Schütteln |
| `fill` | `light`, `normal`, `full` | `normal` | 120, 220 oder 340 Steinchen |
| `seed` | beliebige Zahl | 1 | Massen der Steinchen, Dornen, Stöße, Stimmung der Dornen und der Wand |

Werte außerhalb der Bereiche werden begrenzt. Nicht endliche Zahlen, Text statt einer Zahl und
unbekannte Gesten oder Füllungen werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed
heißt gleiche Samples. Der Klang dauert so lange, bis das letzte Steinchen unten liegt, höchstens
8 s (`tilt-short`), 15 s (`tilt-long`) oder 1,8 s (`shake`). Wird die Grenze erreicht, blendet der
Klang über 0,8 s aus.

Demo: `node demos/rainstick.mjs` schreibt `out/rainstick.wav` (stereo, etwa 23 s). Der Stab wird
steil gekippt und wieder zurück, dann dreimal stärker geschüttelt, zuletzt flach gekippt, sodass
die Steinchen lange und immer dünner rieseln.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/rainstick.mjs` | Gesten, Röhre, Dornen, Klang, Ausgang |
| `instruments/rainstick/particles.mjs` | Teilchensimulation der Steinchen |

## Teilchensimulation

Jedes Steinchen (0,1 bis 0,3 g) bewegt sich längs der Röhrenachse. Es spürt den Anteil der
Schwerkraft entlang der Achse, beim Schütteln die Beschleunigung der Röhre, und Coulomb-Reibung an
der Wand:

```
ü = g sin θ(t) − a_Röhre(t) − μ g cos θ · sign(u),   μ = 0,15
```

Ein ruhendes Steinchen bleibt liegen, solange der Antrieb kleiner ist als die Haftreibung.
Gerechnet wird mit 2 kHz, das genügt, weil ein Steinchen in einem Schritt höchstens Bruchteile
eines Millimeters zurücklegt. Die Stöße bekommen eine zufällige Zeit innerhalb des Schritts.

**Dornen.** Auf dem Weg dx trifft ein Steinchen mit der Wahrscheinlichkeit `λ · |dx|` einen Dorn,
λ = 70 pro Meter. Der Stoß kostet es den größten Teil der Geschwindigkeit: Es behält das 0,12fache bis
0,52fache, in 15 % der Fälle wird es sogar leicht zurückgeworfen. Dazwischen beschleunigt es
wieder. So stellt sich eine mittlere Geschwindigkeit von einigen Dezimetern pro Sekunde ein, und
ein Steinchen braucht für einen Meter einige Sekunden.

**Steinchen untereinander.** Die Röhre ist in Abschnitte von 2 cm geteilt. Ein Steinchen stößt mit
der Rate `30 · (N_Abschnitt − 1) · |u − ū|` mit seinen Nachbarn zusammen, wobei ū die mittlere
Geschwindigkeit im Abschnitt ist. Ein Stoß gleicht 70 % des Unterschieds aus. Das gibt das dichte
Klickern, wenn eine Welle von Steinchen auf den Haufen am unteren Ende trifft.

**Enden.** An den Verschlusskappen prallen die Steinchen ab (15 % der Geschwindigkeit) und kommen zur
Ruhe. Liegt ein Steinchen an der Kappe und wird dagegen gedrückt, bleibt es liegen.

**Haufen.** Beim Kippen liegen anfangs alle Steinchen oben. Der Haufen gibt sie mit einer Rate frei,
die mit seiner Oberfläche und mit der Neigung über dem Schüttwinkel von 22° wächst:

```
Rate = 18 · (0,5 + 1,5 · velocity) · N_Haufen^(2/3) · max(0, sin θ − sin 22°)
```

Ein schwungvolles Kippen wirft die Steinchen mit bis zu `0,8 · velocity` m/s vom Haufen.

## Gesten

| Geste | Bewegung |
| --- | --- |
| `tilt-short` | in 0,25 s auf `45° + 35° · velocity` gekippt, die Steinchen sind nach 4 bis 7 s unten |
| `tilt-long` | auf `25,5° + 9° · velocity` gekippt, knapp über dem Schüttwinkel: Der Haufen gibt langsam nach, 7 bis über 15 s |
| `shake` | waagerecht gehalten und 1,1 s längs geschüttelt, 4 bis 5,5 Hz, Weg bis 1,8 cm, mit harter Umkehr `tanh(k sin ωt) / tanh k` |

## Klang

Jeder Stoß ist ein kurzer Kraftstoß von 2 bis 4 Samples, umso kürzer, je härter er ist, mit der
Stärke `(m · v)^1,1`. Er geht an drei Stellen in den Klang:

* **Dornen.** Ein Dorn ist ein kurzer einseitig eingespannter Stab. Acht Klassen mit Grundtönen
  von 1,5 bis 9,5 kHz (in Dritteloktaven gestaffelt, je Seed verschoben) und der zweiten
  Kragträgermode beim 6,27fachen stehen für alle Dornen. Ein Stoß an einem Dorn trifft eine
  zufällige Klasse. T60 etwa 80 ms bei 2 kHz.
* **Wand.** Acht Wandmoden des Holzskeletts zwischen 420 Hz und 4,1 kHz mit T60 von 60 bis 20 ms,
  dazu die Luftsäule, an beiden Enden geschlossen, mit `f_n = n c / 2L` = 172, 343, 515 Hz … bis zur
  zwölften Mode, leise.
* **Steinchen.** Der Stoß selbst als heller Klick um 7 kHz.

Der Stab liegt quer vor dem Hörer: Jeder Stoß wird nach seiner Lage längs der Röhre ins Stereobild
gesetzt (von 20 % bis 80 % zwischen links und rechts), so wandert das Rieseln von einer Seite zur
anderen.

## Ausgang und Pegel

Hochpass 80 Hz, Tiefpass 14 kHz, Einblendung 4 ms, Ausblendung 0,3 s, erstes und letztes Sample
exakt null. Feste Verstärkung, lautester Wert über drei Seeds:

| Geste | normal, velocity 0,2 | normal, velocity 1 | voll, velocity 1 |
| --- | --- | --- | --- |
| `tilt-short` | −13,5 dBFS | −9,1 dBFS | −6,6 dBFS |
| `tilt-long` | −20,6 | −16,6 | −15,2 |
| `shake` | −21,7 | −5,0 | −3,0 |

Ein Kippen bringt 13000 bis 16000 Dornenstöße und je nach Neigung bis zu 20000 Stöße zwischen
Steinchen. Rechenzeit: etwa 0,4 s für 7 s und 0,45 s für 15 s Klang, `shake` unter 0,1 s.

## Quellen

* P. R. Cook (1997): Physically Informed Sonic Modeling (PhISEM). Rasseln als Summe zufälliger
  Teilchenstöße, die Resonanzen anregen. Hier werden die Teilchen tatsächlich bewegt.
* N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Biegemoden von Stäben
  und Luftsäulen.
