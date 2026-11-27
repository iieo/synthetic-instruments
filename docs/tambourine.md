# Tamburin

Ein Tamburin mit Fell, ohne Samples gerechnet: ein Holzrahmen von 25 cm Durchmesser, darauf ein
Ziegenfell, in fünf Schlitzen des Rahmens je zwei Paare Schellen auf einem Stift. Der Klang
entsteht fast ganz aus Stößen. Wird der Rahmen geruckt, rutschen die Schellen auf ihren Stiften,
prallen gegeneinander und gegen das Holz, und jeder Aufprall bringt die dünnen Metallscheiben zum
Klingen.

```js
import { render } from './instruments/tambourine.mjs';
const y = render({ voice: 'shake', velocity: 0.8, jingles: 'steel', seed: 4 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `hit`, `shake`, `thumb-roll`, `headless` | `hit` | Spielweise |
| `velocity` | 0,01 bis 1 | 0,8 | Schlagkraft, Schüttelweite oder Druck des Daumens |
| `jingles` | `steel`, `brass` | `steel` | Schellen aus Stahl (heller, länger) oder Messing |
| `seed` | beliebige Zahl | 1 | Schlagort, Lage und Stimmung der Schellen, Spiel im Schlitz |

Werte außerhalb der Bereiche werden begrenzt. Nicht endliche Zahlen, Text statt einer Zahl und
unbekannte Spielweisen oder Schellen werfen einen Fehler mit dem Namen des Parameters. Gleicher
Seed heißt gleiche Samples.

Demo: `node demos/tambourine.mjs` schreibt `out/tambourine.wav` (mono, 21,6 s). Erst jede
Spielweise einzeln, dann Messingschellen, danach ein Groove mit 100 BPM und zum Schluss ein
Daumenwirbel, der in einen Schlag mündet.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/tambourine.mjs` | Fell, Rahmen, Spielweisen, Schellenklang, Ausgang |
| `instruments/tambourine/jingles.mjs` | Stoßsimulation eines Schellenpaars |

Mitbenutzt werden die Besselfunktionen und Membranmoden aus `instruments/drums/membrane.mjs` und
`hertzPulse` und `addMode` aus `instruments/mallets/core.mjs`.

## Fell

Das Fell ist eine ideale Kreismembran mit Radius a = 12,5 cm und Flächenmasse σ = 0,28 kg/m², die
Spannung ist so gewählt, dass die Grundmode bei 280 Hz liegt. Die Moden (m, n) liegen bei

```
f_mn = f01 · j_mn / j_01
```

mit den Nullstellen j_mn der Besselfunktion J_m. Ihre Form ist `J_m(j_mn r/a) · cos(mθ)`, die
modale Masse `σ πa² J_(m+1)(j_mn)²` (halbiert für m > 0). Eine Kraft am Ort (r, θ) wirkt auf jede
Mode mit ihrer Form dort. Das Fell klingt kurz (T60 = 0,22 s / √(f/f01)). Höhere Multipole
strahlen beim offenen Rahmen schlecht ab und werden mit 1, 0,5, 0,3 und 0,2 für m = 0 bis 3
gewichtet.

## Rahmen

Der Rahmen mit Schellen und haltender Hand ist eine Masse von 0,55 kg an einer Feder (die Hand,
5 Hz, Dämpfungsgrad 0,5). Er spürt die Kraft F des Schlags und die Rückstellkraft des Fells am
Rand. Nur die rotationssymmetrischen Moden haben ein Nettovolumen
`ν = 2πa² J1(j)/j` und ziehen deshalb am Rand:

```
M ẍ = F(t) + Σ σ ν_k ω_k² q_k − k_H x − c_H ẋ
```

Beim Schütteln ist die Bewegung des Rahmens vorgegeben. Die Hand fährt mit 7,5 bis 9 Hz hin und her,
und umso härter, je stärker geschüttelt wird. Die Form ist ein weich begrenzter Sinus,
`tanh(k sin ωt) / tanh k` mit k = 1 + 3 · velocity, Weg bis 2 cm.

## Schellen

Jedes Paar sitzt auf einem Stift parallel zur Trommelachse und hat im Schlitz ein Spiel von etwa
6 mm. Beide Scheiben (4 bis 4,5 g) bewegen sich relativ zum Rahmen und spüren dessen Beschleunigung
als Trägheitskraft:

```
z̈_i = −ẍ_Rahmen − μ g · sign(ż_i)
```

mit Reibung μ = 0,25 (Stahl) bzw. 0,3 (Messing) auf dem Stift. Haftreibung hält eine ruhende
Scheibe, solange die Beschleunigung unter μ g bleibt. Gerechnet wird mit 48 kHz, die Stöße sind
ereignisbasiert:

* gegen die Schlitzwand: Rückprall mit e = 0,35 (Stahl) bzw. 0,3, Kontaktzeit 0,15 ms
* gegeneinander: gleiche Massen, Impulserhaltung mit e = 0,6 bzw. 0,5, Kontaktzeit 0,03 ms

Jeder Stoß ist ein Hertz-Kraftstoß mit Impuls `1,5 · m · v` und der Kontaktzeit
`T0 · v^(−0,2)`. Er geht in das Kraftsignal der getroffenen Scheibe, ein Zusammenstoß in beide.

Eine Schellenscheibe ist eine gewölbte, dünne Metallscheibe. Ihre Moden stehen im Verhältnis
1 : 1,52 : 2,07 : 2,71 : 3,38 : 4,18, der Grundton liegt zufällig zwischen 3,3 und 4,6 kHz (Stahl)
bzw. 2,6 und 3,7 kHz (Messing). T60 = 0,32 s (Stahl) bzw. 0,22 s (Messing) beim Grundton, höhere
Moden kürzer mit `r^−0,6`. Moden über 16 kHz werden weggelassen. Jede der 20 Scheiben hat ihre
eigene Stimmung, deshalb schimmern die Schellen statt zu klingeln.

## Spielweisen

| Spielweise | Anregung |
| --- | --- |
| `hit` | Handballen auf das Fell, halber Sinus von 2,8 ms, Impuls `0,25 + 1,6 · v^1,3` Ns, Ort zufällig bei 30 bis 55 % des Radius |
| `shake` | vorgegebene Rahmenbewegung über 0,75 s, Fell nicht angeregt |
| `thumb-roll` | ein feuchter Daumen rutscht am Rand entlang und haftet und gleitet 30 bis 45 Mal pro Sekunde, jede Ablösung ist ein kleiner Stoß von 1,2 ms auf das Fell bei 88 % des Radius, über 1,45 s an- und abschwellend |
| `headless` | Tamburin ohne Fell gegen die Handfläche: Stoß direkt auf den Rahmen, dazu Holzmoden des Rahmens bei 410, 930, 1650 und 2480 Hz |

## Ausgang und Pegel

Fell und Schellen werden addiert (Schellen mit Gewicht 0,12), danach Hochpass 70 Hz, Tiefpass
15 kHz, Ein- und Ausblendung, erstes und letztes Sample exakt null. Die Verstärkung ist fest. Lautester
Wert über acht Seeds:

| Spielweise | Stahl, velocity 0,2 | Stahl, velocity 1 | Messing, velocity 1 |
| --- | --- | --- | --- |
| `hit` | −21,6 dBFS | −5,5 dBFS | −6,1 dBFS |
| `shake` | −29,0 | −13,7 | −13,7 |
| `thumb-roll` | −23,1 | −17,4 | −13,3 |
| `headless` | −23,3 | −7,9 | −7,9 |

Über 100 Seeds streut der Schlag bei velocity 1 um etwa 4 dB, das Maximum liegt bei −3,1 dBFS.
Die Schellen sind reich an Anteilen zwischen 6 und 12 kHz, der größte Sprung von Sample zu Sample
kann deshalb den Spitzenwert erreichen. Rechenzeit: 60 bis 230 ms je nach Spielweise, der
Daumenwirbel (1,9 s) unter 0,2 s.

## Was fehlt

Die Schellen wirken nicht auf den Rahmen zurück, und Fell und Rahmen sind nur über die Randkraft
der symmetrischen Moden gekoppelt. Eine Schelle, die gegen den Stift selbst schlägt, ist nicht
modelliert.

## Quellen

* P. R. Cook (1997): Physically Informed Sonic Modeling (PhISEM). Stochastische Teilchenmodelle
  für Rasseln, hier durch eine echte Stoßsimulation ersetzt.
* N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Membranmoden.
