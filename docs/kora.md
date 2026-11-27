# Kora

`instruments/kora.mjs` ist eine westafrikanische Stegharfe der Mande. Eine halbe Kalebasse von etwa 50 cm Durchmesser ist mit Kuhhaut bespannt, ein langer Hals führt durch sie hindurch. Die 21 Nylonsaiten laufen vom Hals über einen hohen, gekerbten Steg, der auf der Haut steht, zu einem Ring am unteren Ende. Die Spielerin hält zwei Griffstäbe und zupft mit Daumen und Zeigefinger beider Hände. Auf manchen Instrumenten steckt oben am Steg ein Blech mit Drahtringen, die Nyenyemo, das beim Spielen rasselt.

```js
import { render, meta } from './instruments/kora.mjs';
// meta.presets: ['thumb', 'index', 'nyenyemo'], meta.range: [41, 76]
const note = render({ midi: 65, velocity: 0.8, duration: 2, preset: 'nyenyemo', buzz: 0.8 });
```

Saitenschleife und Anregung kommen aus `instruments/strings-plucked/`, die Moden der runden Membran aus `instruments/banjo/head.mjs`.

## Saiten

Die 21 Saiten reichen diatonisch von F2 bis E5. Die Tastatur lässt jeden Halbton zu, als wäre die Saite umgestimmt. Die Länge fällt von etwa 1,1 m bei der tiefsten auf 0,4 m bei der höchsten Saite,

```
L = 1,1 m · (f_F2 / f0)^0,55
```

die Wellengeschwindigkeit `c = 2 L f0` bestimmt, wie breit die Kontaktfläche des Fingers in Laufzeit ist.

Jede Saite ist eine Wellenleiter-Schleife mit zwei Polarisationen (Abklingzeit der stark an den Steg gekoppelten mal 0,6, die schwache 0,3 bis 0,7 Cent höher und mit 60 % Anteil). Nylon ohne Steifigkeit. Abklingzeit am Grundton 3,2 s bei 110 Hz und 1,6 s bei 660 Hz, bei 3 kHz 0,45 und 0,3 s. Die Haut nimmt der Saite viel Energie ab, deshalb klingt sie kürzer als an einer Konzertharfe.

## Anschlag

Die Saite wird als Dreieck ausgelenkt und losgelassen, eine Periode der Steigung geht über die Kontaktbreite geglättet in die Schleife.

| Preset | Finger | Anschlagstelle vor dem Steg | Kontakt | Klick | Nyenyemo `buzz` |
|---|---|---|---|---|---|
| `thumb` | Daumen, drückt die Saite weg | 20 cm | 12 mm | 0 | 0 |
| `index` | Zeigefinger, Nagelkante | 15 cm | 4 mm | 0,2 | 0 |
| `nyenyemo` | Zeigefinger mit Rasselblech | 15 cm | 4 mm | 0,2 | 0,6 |

Der Klick des Nagels sind 3 ms bandpassgefiltertes Rauschen bei 3 bis 4,2 kHz. Leiser Anschlag verbreitert den Kontakt bis aufs Doppelte.

## Haut und Kalebasse

Die Haut ist eine runde, am Rand eingespannte Membran. Ihre Moden folgen den Nullstellen der Besselfunktionen,

```
f_mn = f_01 · j_mn / j_01
```

mit `f_01 = 135 Hz`, weil die Kuhhaut dick und nicht sehr straff ist. Der Steg steht bei 28 % des Radius, jede Mode bekommt die Form `J_m(j_mn · 0,28)` als Anregung und ein Abstrahlgewicht (1 für `m = 0`, 0,55 für `m = 1`, 0,35 darüber). Güte 10, mit `m` leicht steigend. Das sind 178 Moden bis 2,7 kHz. Die Luft in der Kalebasse atmet durch das Schallloch an der Seite, eine Helmholtz-Mode bei 95 Hz (Güte 5). Darüber liegt ein schwacher, pseudozufälliger Satz Moden bis 6 kHz für die Schale. Ein Hochpass bei 60 Hz, ein Hochpass erster Ordnung bei 400 Hz für die Abstrahlung und ein Tiefpass bei 9 kHz.

## Nyenyemo

Auf dem Blech liegen drei Drahtringe. Jeder ruht unter der Schwerkraft auf dem Blech und bewegt sich mit, solange das Blech nicht schneller nach unten beschleunigt als `g`. Dann hebt er ab, fliegt frei und schlägt wieder auf. Gerechnet wird in jedem Sample:

```
a_p = 800 · y(t)                      Beschleunigung des Blechs aus dem abgestrahlten Signal, in m/s²
v_p, y_p                              Geschwindigkeit und Weg des Blechs (Integration mit Leck bei 4 Hz)
v_r -= g_r · dt,  y_r += v_r · dt     freier Flug des Rings
wenn y_r ≤ y_p:  Stoß mit Δv = v_p - v_r,  v_r = v_p + e · Δv,  y_r = y_p
```

mit `g_r` gleich 0,8 bis 1,3 g je Ring (die Ringe liegen verschieden fest) und der Stoßzahl `e` von 0,25 bis 0,35. Jeder Stoß mit mehr als `4 g · dt` regt die Moden seines Rings an, drei bis vier Resonatoren zwischen 1,9 und 6,9 kHz mit Güten von 40 bis 70, proportional zur Aufprallgeschwindigkeit. Das Rasseln läuft durch einen Hochpass bei 1,2 kHz und einen Tiefpass bei 8 kHz und wird mit `buzz` gewichtet.

Weil die Ringe nur abheben, wenn das Blech stark genug schwingt, rasselt ein lauter, tiefer Ton länger als ein leiser oder hoher. Gemessen mit `buzz` 0,6 und Velocity 0,8: bei F2 liegt das Rasseln 3 bis 9 dB unter dem Ton und hält gut eine Sekunde, bei E5 liegt es 9 bis 18 dB darunter und ist nach 0,4 s vorbei. Bei C4 mit Velocity 0,3 hört es nach 0,3 s auf.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 41 bis 76 | 60 | Tonhöhe, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert auch, wie lange die Ringe rasseln |
| `duration` | 0 bis 30 s | 1,5 | Zeit bis zum Abdämpfen, danach 0,35 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,8 Cent), Anschlagstelle, Abklingzeit |
| `preset` | `thumb`, `index`, `nyenyemo` | `index` | Finger und Rasselblech |
| `buzz` | 0 bis 1 | je Preset | Anteil des Nyenyemo |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, oder ein unbekanntes Preset ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über alle drei Presets, jeden zweiten Halbton von 41 bis 75, Velocity 0,2, 0,6 und 1, zwei Seeds, mit und ohne `buzz: 1` (648 Töne):

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `thumb` −3,8, `index` −3,4, `nyenyemo` −3,4 dBFS, mit `buzz` 1 −3,0 bis −3,4 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, jeder Halbton) | `thumb` −8,0, `index` −7,6, `nyenyemo` −6,8 dBFS |
| Größter Sprung von Sample zu Sample | 0,27 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 5·10⁻⁵ |
| Stimmung (Spektralspitze 0,25 bis 1 s, jeder Halbton, drei Seeds, 324 Töne) | höchstens 1,3 Cent |
| Rechenzeit für einen 1 s langen Ton | 0,08 s |
| Hörbeispiel `demos/kora.mjs` | −21,0 LUFS, Spitze −3,0 dBFS |

## Grenzen

- Die Ringe spüren nur die abgestrahlte Bewegung der Haut, sie wirken nicht auf Steg und Saite zurück.
- Benachbarte Saiten schwingen nicht mit.
- Die Haut ist linear, ihre Spannung ändert sich nicht mit Feuchte oder Lautstärke.

## Quellen

- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998 (runde Membran, Saiten).
