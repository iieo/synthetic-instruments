# Kontrabass

`instruments/contrabass.mjs` ist ein gestrichener Kontrabass mit Orchesterstimmung E1 A1 D2 G2. Saite, Bogen und Reibung kommen aus dem Wellenleitermodell in `instruments/strings-bowed/` (siehe `docs/bowed-strings.md`), Korpus und Spielweisen sind eigene. Den gezupften Kontrabass gibt es als `bass.mjs` mit `style: 'upright'`.

```js
import { render, renderPhrase, meta } from './instruments/contrabass.mjs';
// meta.presets: ['arco', 'marcato', 'sul-tasto'], meta.range: [28, 67]
const note = render({ midi: 28, velocity: 0.8, duration: 3, preset: 'arco' });
```

```
node demos/contrabass.mjs   # schreibt out/contrabass.wav
```

## Saite und Bogen in der tiefen Lage

Das tiefe E schwingt mit 41,2 Hz, eine Periode dauert 24 ms. Damit sich die Helmholtz-Bewegung sauber aufbaut, braucht die Saite nach Guettler (2002) eine Mindestzahl von Perioden, in denen die Bogengeschwindigkeit steigt. Das Modell rechnet mit mindestens 12 Perioden, beim tiefen E also knapp 0,3 s. Darum spricht der Kontrabass langsam an, und das ist auch beim echten Instrument so.

| Größe | Wert |
|---|---|
| Bogenposition `β` | 0,13 |
| Bogengeschwindigkeit | 0,06 bis 0,34 je nach `velocity` |
| Nachklingzeit der freien Saite | 3,2 s, nach dem Abheben 0,6 s |
| Vibrato | ab 0,4 s, Rate 4,9 Hz, Tiefe ±15 Cent |

## Korpus

Der Korpus ist etwa 110 cm lang. Die Luftmode A0 liegt bei 61 Hz, die Hauptmoden des Korpus zwischen 96 und 146 Hz, weitere Moden bis 380 Hz. Ab 420 Hz liegen 24 dichte Moden bis 3,6 kHz mit einem Maximum der Hüllkurve bei 1,1 kHz. Darauf folgen ein Tiefpass zweiter Ordnung bei 2,6 kHz und zwei Hochpässe zweiter Ordnung bei 36 Hz. Der Grundton der tiefsten Noten liegt unter der Luftmode und wird kaum abgestrahlt, man hört ihn über die Obertöne. Die Werte sind Größenordnungen aus der Literatur (Askenfelt 1982, Fletcher und Rossing 1998).

## Spielweisen

| Preset | Bogen | Unterschied zu Arco |
|---|---|---|
| `arco` | normal, `β = 0,13` | |
| `marcato` | schwer, schneller Ansatz | Kraft 0,95 statt 0,75, Ansatz 70 ms, der Strich endet nach höchstens 0,32 s |
| `sul-tasto` | über dem Griffbrett, `β = 0,26` | weniger Kraft, die Stegreflexion verliert mehr Höhen (`hfLoss` 0,75), mehr Bogenrauschen |

Über dem Griffbrett regt der Bogen hohe Teiltöne schwächer an: Teilton `n` wird mit `sin(n π β)` gewichtet, bei `β = 0,26` fällt der 4. Teilton fast weg. Der Ton wird rund und luftig.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 67 | 40 | Tonhöhe, ganzzahlig |
| `velocity` | 0,02 bis 1 | 0,8 | Bogengeschwindigkeit |
| `duration` | 0,05 bis 20 s | 1,5 | Länge des Bogenstrichs |
| `seed` | Zahl | 1 | Vibrato und Bogenrauschen |
| `preset` | `arco`, `marcato`, `sul-tasto` | `arco` | Spielweise |
| `vibrato` | `on`, `off` | `on` | Vibrato der linken Hand |

`renderPhrase({ notes, seed, preset })` spielt eine Phrase mit Legato und Bogenwechseln. Werte außerhalb des Bereichs werden auf den Rand gesetzt. Eine Zahl, die nicht endlich ist, ein unbekanntes Preset oder ein anderer Wert als `on`/`off` für `vibrato` ergibt einen Fehler. Ausgabe ist mono mit 48 kHz.

## Messwerte

Jeder Halbton von 28 bis 67, Velocity 0,3, 0,8 und 1, Seeds 1 und 2, Notenlänge 1 s:

| Messgröße | Arco | Marcato | Sul tasto |
|---|---|---|---|
| Lautester Ton bei Velocity 1 | −5,7 dBFS | −7,7 dBFS | −7,2 dBFS |
| Größter Sprung von Sample zu Sample | 0,046 | 0,039 | 0,055 |
| Stimmung ohne Vibrato (0,5 bis 0,95 s) | höchstens 2,3 Cent | höchstens 3,8 Cent | höchstens 3,6 Cent |
| Rechenzeit für einen Ton von 1 s | unter 0,11 s | unter 0,1 s | unter 0,07 s |

Erstes und letztes Sample sind exakt 0, es gibt keine nicht endlichen Werte, der Gleichanteil liegt unter 2·10⁻⁹.

## Grenzen

- Mitschwingende leere Saiten und das Schnarren der Saite am Griffbrett fehlen.
- Der Bogenwechsel ist für alle Lagen gleich schnell, ein Bassist würde in der tiefsten Lage längere Striche spielen.

## Quellen

- K. Guettler: On the creation of the Helmholtz motion in bowed strings. Acta Acustica 88, 2002.
- A. Askenfelt: Eigenmodes and tone quality of the double bass. KTH STL-QPSR 23(4), 1982.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- J. C. Schelleng: The bowed string and the player. JASA 53(1), 1973.
