# Glasharmonika

`instruments/glass-harmonica.mjs` erzeugt eine Glasharmonika nach Benjamin Franklin: Glasschalen
abgestufter Größe stecken ineinander auf einer waagrechten Achse, die sich dreht. Der Spieler hält
nasse Finger an die Ränder. Die Haut haftet am Glas, wird mitgezogen und rutscht zurück, immer
wieder, und regt so die Schale zu einem fast reinen Ton an. Gerechnet wird ein Reibkontakt an einer
Modalbank, ohne Samples. Demo: `node demos/glass-harmonica.mjs` schreibt `out/glass-harmonica.wav`.

```js
import { render } from './instruments/glass-harmonica.mjs';
const x = render({ midi: 72, velocity: 0.7, duration: 2 }); // Float64Array, mono, 48 kHz
```

## Schnittstelle

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 55 bis 91, Standard 72 | Tonhöhe, G3 bis G6 (Franklins Umfang) |
| `velocity` | 0,05 bis 1, Standard 0,7 | wie fest und wie schnell der Finger reibt, bestimmt vor allem die Lautstärke |
| `duration` | 0,25 bis 30 s, Standard 1,5 | Zeit, die der Finger auf dem Rand liegt. Danach klingt die Schale frei aus |
| `seed` | beliebige Zahl | Stimmung (±0,5 Cent), Aufspaltung der Modenpaare, Rauigkeit der Haut |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, die kürzeste Berührung ist 0,25 s, denn
der Ton braucht etwa 0,15 s, bis er steht. NaN, unendliche Werte und Text statt einer Zahl werfen
einen Fehler mit dem Namen des Parameters.

## Schale

Eine dünne Schale schwingt vor allem in Ringmoden: Der Rand verformt sich zu einem Oval (n = 2), zu
einem abgerundeten Dreieck (n = 3) und so weiter. Für eine dünne Halbkugelschale ohne Dehnung gilt
nach Rayleigh

```
f_n ∝ n (n² − 1) / √(n² + 1)   →   1 : 2,83 : 5,42 : 8,77 : 12,9   (n = 2 bis 6)
```

Eine Glasharmonika-Schale ist zum Boden hin dicker. Das senkt die höheren Moden; im Modell um den
Faktor 0,94 je Stufe über n = 2. Der Ton ist die (2,0)-Mode. Jede Ringmode ist ein Paar (cos nθ und
sin nθ). Das ungleichmäßige Glas trennt die beiden um 0,02 bis 0,06 % (bei n > 2 doppelt so viel),
daraus wird die langsame Schwebung im Nachklang. Der Finger legt fest, wo das Schwingungsmuster
sitzt: Ein Glied des Paars hat seinen Bauch unter dem Finger und wird angetrieben, das andere kaum.

Glas dämpft wenig, Verlustfaktor η = 7·10⁻⁴, also `T60 = min(6 s, 2,2 / (f η))`: 6 s bei G3 und
G4, 2 s bei G6. Abgestrahlt wird mit dem Gewicht `f / (f + 150 Hz)`, höhere Ringmoden leiser
(0,5 / (n − 1)). Ein Hochpass bei 30 Hz hält Gleichanteil fern.

## Reibung

Jede Mode ist ein komplexer Ein-Pol-Zustand z, Realteil die Geschwindigkeit, Imaginärteil ω mal die
Auslenkung, mit `z ← r e^(iω) z` je Sample. Ein Reibimpuls `F / SR` ändert die Geschwindigkeit der
Mode k um `φk F / (mk SR)`. Damit ist die Geschwindigkeit des Glases unter dem Finger in jedem Sample

```
v = v_frei + Y·F,   Y = Σ φk² / (mk SR)
```

Die Reibzahl der nassen Haut fällt mit der Gleitgeschwindigkeit u:

```
μ(u) = μd + (μs − μd) · v0 / (v0 + u),   μs = 0,95, μd = 0,4, v0 = 0,03 m/s
```

- Haften, wenn `|v_frei − vb| ≤ Y μs FN`. Dann ist `F = −(v_frei − vb) / Y`.
- Sonst Gleiten: `u = D − Y FN μ(u)` mit `D = |v_frei − vb|` führt auf
  `u² + u (v0 − D + a) + v0 (a − D) + c = 0` mit `a = Y FN μd`, `c = Y FN (μs − μd) v0`. Diese
  Gleichung hat genau eine positive Lösung. `F = −sign(v_frei − vb) · FN · μ(u)`.

Dieser Löser steckt in `instruments/glass-harmonica/friction.mjs` und wird auch für den Bogen der
Crotales verwendet.

Der fallende Ast der Reibkurve wirkt wie eine negative Dämpfung. Ist sie stärker als die Dämpfung des
Glases, wächst die Schwingung aus dem Rauschen der Haut heraus an, bis die Haut in jeder Periode kurz
haftet. Das ist der weiche Einsatz: Der Ton schwillt in etwa 0,15 bis 0,18 s auf. Weil die tiefste
Ringmode am wenigsten gedämpft ist, gewinnt sie. Der Finger treibt die Tangentialbewegung am Rand an,
sie ist bei einer Ringmode 1/n der radialen.

Effektive Größen: Die Achse dreht sich gut eine Umdrehung pro Sekunde, der Rand läuft also mit einigen
Dezimetern pro Sekunde. Die weiche Fingerkuppe nimmt den größten Teil davon auf; was zwischen Haut und
Glas gleitet, sind wenige Zentimeter pro Sekunde. Das Modell rechnet deshalb mit einer
Gleitgeschwindigkeit `vb = 0,06 · (0,4 + 0,6 · velocity)` m/s und einer effektiven Modalmasse von 12 g
bei G4, die mit `f^−0,25` fällt. Beides sind eingestellte Werte, keine gemessenen Massen. Die
Normalkraft ist `FN = 0,8 + velocity` N. Der Finger setzt in 0,12 s (leise) bis 0,06 s (fest) auf und
hebt in 80 ms ab. Rillen der Fingerkuppe und der Wasserfilm modulieren die Reibung mit
tiefpassgefiltertem Rauschen (300 Hz, ±8 %).

## Stimmung

Die Haftphasen ziehen die selbsterregte Schwingung unter die Frequenz der freien Schale, bei den
schweren tiefen Schalen am meisten. Gemessen (Mittel über drei Seeds und fünf velocities, zwischen
1,0 und 2,2 s):

| MIDI | 55 | 61 | 67 | 73 | 79 | 85 | 91 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Abweichung (Cent) | −14,8 | −14,1 | −12,7 | −10,3 | −6,9 | −3,7 | −1,6 |

Weil Normalkraft und Gleitgeschwindigkeit gemeinsam mit velocity steigen, hängt die Abweichung kaum
von velocity ab. Jede Schale wird um diesen Betrag höher gestimmt, dazwischen linear interpoliert.
Danach liegt der gestrichene Ton über MIDI 55 bis 91, velocity 0,05 bis 1 und mehrere Seeds innerhalb
von 1,6 Cent.

## Messung

- Pegel: lauteste Note bei velocity 1 um −3,1 dBFS (G6). Bei velocity 0,05 liegt der Ton etwa 7 dB
  tiefer.
- Einsatz bis zur halben Leistung des stehenden Tons: 0,15 bis 0,18 s über den ganzen Umfang.
- Eine Note mit einer Sekunde Berührung rendert in etwa 25 ms (mit sechs Sekunden Nachklang).
- Jede Note beginnt bei null und endet mit einer 80-ms-Kosinus-Blende.

## Bekannte Schwächen

- Modalmasse und Gleitgeschwindigkeit sind effektive Größen. Die Haut als eigene Feder mit Masse ist
  nicht modelliert.
- Die Drehung selbst fehlt: Eine rotierende Schale lässt ihr Schwingungsmuster etwas nachlaufen
  (Bryan-Effekt), das gäbe eine leichte zusätzliche Schwebung.
- Mehrere Finger auf einer Schale und das Wasser in der Wanne unter der Achse fehlen.
- Kein Raum, keine Stereoabbildung.
