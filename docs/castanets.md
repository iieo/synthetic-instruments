# Kastagnetten

Spanische Kastagnetten, ohne Samples gerechnet. Ein Paar besteht aus zwei ausgehöhlten Schalen aus
hartem Holz, die an einer Schnur über dem Daumen hängen. Die Finger klappen die Schalen
zusammen. Die rechte Hand spielt die höhere Hembra, die linke die tiefere Macho. Dazu kommen
Stielkastagnetten aus dem Orchester: zwei Schalen an einem Holzbrett mit Griff, die beim
Schütteln gegen das Brett schlagen.

```js
import { render } from './instruments/castanets.mjs';
const y = render({ voice: 'carretilla', velocity: 0.8, material: 'granadilla', seed: 2 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | `hembra`, `macho`, `golpe`, `carretilla`, `stick`, `stick-roll` | `hembra` | Spielweise |
| `velocity` | 0,01 bis 1 | 0,8 | Schließgeschwindigkeit der Schalen, `0,3 + 2,7 · velocity^1,3` m/s |
| `material` | `granadilla`, `fiber` | `granadilla` | Holz oder faserverstärkter Kunststoff |
| `seed` | beliebige Zahl | 1 | Streuung von Impuls, Moden, Hohlraum und Timing |

Werte außerhalb der Bereiche werden begrenzt. Nicht endliche Zahlen, Text statt einer Zahl und
unbekannte Spielweisen oder Materialien werfen einen Fehler mit dem Namen des Parameters. Gleicher
Seed heißt gleiche Samples, jeder Seed klingt etwas anders.

Demo: `node demos/castanets.mjs` schreibt `out/castanets.wav` (stereo, 21,6 s). Erst jede
Spielweise einzeln und die Kunststoffkastagnetten, dann ein Muster im Dreivierteltakt mit
150 BPM aus Wirbeln, Einzelschlägen und Golpes, am Ende die Stielkastagnetten.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `instruments/castanets.mjs` | Schalen, Luftstoß, Hohlraum, Spielweisen, Ausgang |

Mitbenutzt werden der Hertz-Kontakt `hertzPulse` und der Modenresonator `addMode` aus
`instruments/mallets/core.mjs`.

## Was beim Zusammenklappen passiert

Ein Klapp besteht aus drei Schallquellen, die alle aus derselben Bewegung folgen.

**Stoß der Schalen.** Die Ränder treffen mit der Geschwindigkeit v aufeinander. Der Kontakt ist
ein Hertz-Kontakt `F = K δ^1,5` mit der reduzierten Masse μ = m/2 (Schale 10 bis 12 g) und dem
Impuls

```
J = μ · v · (1 + e)
```

mit der Stoßzahl e = 0,45 für Holz und 0,55 für Kunststoff. Die Kontaktzeit hängt nach Hertz von
der Geschwindigkeit ab, `T = T0 · v^(−0,2)`, mit T0 = 0,12 ms (Holz) und 0,09 ms (Kunststoff).
Ein schneller Schlag ist also kürzer und heller.

**Luftstoß.** Zwischen den Schalen sitzt Luft. Solange sich der Spalt schließt, wird das Volumen
`Q = ½ · πa² · v` pro Sekunde herausgedrückt. Im Fernfeld ist der Schalldruck proportional zur
Änderung des Volumenflusses, `p ∝ dQ/dt`. Der Fluss baut sich auf, während die Finger die Schale
über 2,5 bis 4 ms beschleunigen, und bricht am Ende ab: Unter einem Spalt von etwa 0,3 mm wächst
der Strömungswiderstand im Randspalt mit 1/h³, der Fluss wird gedrosselt. Mit `x = h / 0,3 mm`
gilt

```
Q(t) = Q0 · s(t) · x³ / (1 + x³)
```

mit einem weichen Anstieg s(t). Je schneller die Schale, desto kürzer der Abbruch, desto heller der
Knall.

**Hohlraum.** Wenn die Ränder aufliegen, bleibt innen ein kleiner Hohlraum (1,3 bis 2 cm³), der nur
an der Schnurseite durch einen Spalt offen ist. Er wirkt als Helmholtz-Resonator:

```
f_H = c / (2π) · √(S / (V · L))
```

Mit S = 0,11 cm² und L = 3 mm liegt die Hembra bei etwa 2,6 kHz, die Macho bei 2,3 kHz. Die
Güte ist klein (Q = 5), der Ton klingt in wenigen Millisekunden ab. Ein Teil der bewegten Luft
(60 % von Q0) bleibt im Hohlraum und regt ihn an.

## Die Schalen

Eine Kastagnettenschale ist eine flache, gewölbte Holzscheibe mit 4,8 bis 5,4 cm Durchmesser. Ihre
Moden stehen im Verhältnis

```
1 : 1,58 : 2,21 : 2,93 : 3,71 : 4,66 : 5,62
```

mit dem Grundton f1 = 2950 Hz (Hembra), 2450 Hz (Macho) und 2700 Hz (Stielkastagnette). Kunststoff
liegt um den Faktor 1,15 höher. Jede Mode wird mit ihrer Amplitude am Rand (dort trifft der Stoß)
und ihrem Nettovolumen gewichtet, denn eine kleine Schale strahlt vor allem als atmende Quelle
ab. Modale Masse m/4, Schalldruck proportional zur Beschleunigung:

```
a_k = φ_k(Rand) / (m/4) · ν_k · πa² · ω_k
```

Abklingzeit T60 = 45 ms beim Grundton (Holz, 75 ms Kunststoff), für höhere Moden
`T60 · (1/r_k)^0,7`. Moden über 16 kHz werden weggelassen.

## Spielweisen

| Spielweise | Was passiert |
| --- | --- |
| `hembra` | ein Klapp der rechten, höheren Kastagnette |
| `macho` | ein Klapp der linken, tieferen Kastagnette |
| `golpe` | beide Hände zugleich, die linke 2 bis 7 ms später |
| `carretilla` | Wirbel: kleiner Finger, Ringfinger, Mittelfinger, Zeigefinger der rechten Hand im Abstand von 26 bis 34 ms und steigender Stärke, dann schließt die linke Hand ab |
| `stick` | Stielkastagnetten, einmal geschüttelt: beide Schalen schlagen kurz nacheinander aufs Brett und springen nach |
| `stick-roll` | Stielkastagnetten, 0,85 s mit etwa 9 Hz geschüttelt: bei jeder Umkehr fliegt die Schale auf der hinteren Seite ans Brett |

Bei den Stielkastagnetten springt jede Schale mit der Stoßzahl e zurück und fällt nach
`6 + 12 · v` ms wieder auf das Brett, bis sie liegen bleibt. Die Schalen sitzen auf beiden Seiten
des Bretts und drücken es in entgegengesetzte Richtungen. Das Brett (7 × 20 cm) hat eigene Moden
bei 680, 1290, 1870, 2620 und 3400 Hz und gibt dem Klang ein hölzernes Klopfen, das den
Handkastagnetten fehlt.

## Ausgang und Pegel

Hochpass 150 Hz, Tiefpass 14 kHz, kurze Ein- und Ausblendung, erstes und letztes Sample exakt
null. Die Verstärkung ist fest, keine Normierung pro Schlag. Lautester Schlag über acht Seeds bei
velocity 1:

| Spielweise | Holz, velocity 0,2 | Holz, velocity 1 | Kunststoff, velocity 1 |
| --- | --- | --- | --- |
| `hembra` | −23,1 dBFS | −8,7 dBFS | −6,4 dBFS |
| `macho` | −22,2 | −7,5 | −4,9 |
| `golpe` | −21,0 | −6,8 | −4,1 |
| `carretilla` | −22,3 | −7,6 | −5,2 |
| `stick` | −19,8 | −5,7 | −3,1 |
| `stick-roll` | −20,6 | −5,8 | −4,1 |

Ein Klapp ist reich an hohen Frequenzen. Der größte Sprung von Sample zu Sample liegt bei 0,55 bis
0,88 des Spitzenwerts, ähnlich wie bei Hi-Hat und Shaker im Schlagzeug. Rechenzeit: unter 5 ms für
einen Schlag, etwa 10 ms für `stick-roll`.

## Quellen

* T. D. Rossing (2000): Science of Percussion Instruments. Kapitel über Holzinstrumente.
* N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Helmholtz-Resonator
  und Hertz-Kontakt.
