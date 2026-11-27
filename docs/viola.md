# Bratsche

`instruments/viola.mjs` ist eine gestrichene Bratsche. Saite, Bogen und Reibung kommen aus demselben Wellenleitermodell wie Violine und Cello (`instruments/strings-bowed/`, beschrieben in `docs/bowed-strings.md`). Eigen sind der Bratsche der Korpus, die Stimmung C3 G3 D4 A4, zwei weitere Spielweisen und ein gezupfter Ton.

```js
import { render, renderPhrase, meta } from './instruments/viola.mjs';
// meta.presets: ['arco', 'sul-ponticello', 'pizzicato'], meta.range: [48, 88]
const note = render({ midi: 55, velocity: 0.7, duration: 2, preset: 'arco', vibrato: 'on' });
const phrase = renderPhrase({ seed: 2, notes: [{ midi: 48, dur: 1.5, vel: 0.4, velEnd: 0.8 }, { midi: 55, dur: 1, vel: 0.8, slur: true }] });
```

```
node demos/viola.mjs   # schreibt out/viola.wav
```

## Korpus

Die Bratsche ist etwa 15 % länger als die Violine, aber eine Quinte tiefer gestimmt. Für ihre Stimmung müsste der Korpus etwa 1,5 mal so groß sein, das ließe sich nicht mehr unter dem Kinn halten. Deshalb liegen die Signaturmoden relativ zu den Saiten hoch: die Luftmode A0 der F-Löcher bei 228 Hz liegt über der leeren C-Saite (131 Hz) und der G-Saite (196 Hz). Die tiefe Lage klingt dadurch verhangen, die mittlere etwas nasal. Das ist der hörbare Unterschied zur Violine, deren A0 bei 275 Hz knapp über ihrer tiefsten Saite (196 Hz) liegt.

Die Moden sind Zwei-Pol-Resonatoren, angeregt von der Stegkraft:

| Mode | Frequenz | Güte |
|---|---|---|
| A0 (Luft) | 228 Hz | 16 |
| CBR | 335 Hz | 20 |
| B1− | 392 Hz | 22 |
| B1+ | 468 Hz | 24 |
| weitere | 560 bis 880 Hz | 26 bis 30 |

Oberhalb von 950 Hz liegen 26 dichte Moden mit wechselnder Polarität bis 8 kHz. Ihre Hüllkurve hat ihr Maximum bei 2,2 kHz und ist schwächer als der Stegbuckel der Violine. Darauf folgen ein Tiefpass zweiter Ordnung bei 6 kHz und zwei Hochpässe zweiter Ordnung bei 150 Hz. Die Werte sind Größenordnungen aus der Literatur (Fletcher und Rossing 1998, Woodhouse 2014), keine Messung an einem bestimmten Instrument.

## Arco

Bogenposition `β = 0,15`, Reibung `μs = 0,8`, `μd = 0,3`, Bogengeschwindigkeit 0,06 bis 0,32 je nach `velocity`, Nachklingzeit der freien Saite 2,0 s. Vibrato setzt nach etwa 0,3 s ein, Rate 5,4 Hz, Tiefe etwa ±17 Cent. Die oberste Oktave bekommt bis zu 4 dB mehr Pegel, weil kurze Saiten weniger Kraft auf den Steg geben.

## Sul ponticello

Der Bogen streicht dicht am Steg, `β = 0,04`. Nach Schelleng (1973) liegt die nötige Mindestkraft dort viel höher, die Höchstkraft nur etwas: die Bogenkraft wird deshalb kleiner gewählt (`pressure` 0,4 statt 0,7, bezogen auf `v/β`). Mit größerer Kraft fällt das Modell in raue Bewegungen mit mehreren Gleitphasen pro Periode. Die Stegreflexion verliert weniger Höhen (`hfLoss` 0,1 statt 0,62), der Korpus strahlt oberhalb von 3 kHz stärker ab, und ein Hochpass bei 380 Hz nimmt den Grundton zurück. Der spektrale Schwerpunkt steigt dadurch von etwa 0,8 bis 2 kHz (Arco) auf 1,9 bis 3,4 kHz. So entsteht der glasige, pfeifende Klang.

## Pizzicato

Der gezupfte Ton nutzt die Saitenschleife aus `instruments/strings-plucked/`: eine Periode der Steigung einer Dreiecksauslenkung, gezupft etwa ein Viertel der leeren Saitenlänge vom Steg, mit zwei Polarisationen und den Korpusmoden der Tabelle oben. Die Nachklingzeit liegt bei

```
T60 = 0,6 s + 1,0 s · min(1, 110 Hz / f0)
```

nach `duration` dämpft der Finger die Saite ab.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 48 bis 88 | 60 | Tonhöhe, ganzzahlig |
| `velocity` | 0,02 bis 1 | 0,8 | Bogengeschwindigkeit bzw. Zupfstärke |
| `duration` | 0,05 bis 20 s | 1 | Länge des Bogenstrichs, beim Pizzicato Zeit bis zum Abdämpfen |
| `seed` | Zahl | 1 | Vibrato, Bogenrauschen, Zupfstelle |
| `preset` | `arco`, `sul-ponticello`, `pizzicato` | `arco` | Spielweise |
| `vibrato` | `on`, `off` | `on` | Vibrato der linken Hand |

`renderPhrase({ notes, seed, preset })` spielt eine Phrase auf einer Saite mit Legato und Bogenwechseln wie bei der Violine, `preset` ist dort `arco` oder `sul-ponticello`. Werte außerhalb des Bereichs werden auf den Rand gesetzt. Eine Zahl, die nicht endlich ist, ein unbekanntes Preset oder ein anderer Wert als `on`/`off` für `vibrato` ergibt einen Fehler. Ausgabe ist mono mit 48 kHz.

## Messwerte

Jeder Halbton von 48 bis 88, Velocity 0,3, 0,8 und 1, Seeds 1 und 2, Notenlänge 1 s:

| Messgröße | Arco | Sul ponticello | Pizzicato |
|---|---|---|---|
| Lautester Ton bei Velocity 1 | −7,7 dBFS | −5,6 dBFS | −8,7 dBFS |
| Größter Sprung von Sample zu Sample | 0,048 | 0,17 | 0,064 |
| Stimmung ohne Vibrato (0,5 bis 0,95 s) | höchstens 5,8 Cent | höchstens 5,8 Cent | höchstens 0,9 Cent |
| Rechenzeit für einen Ton von 1 s | unter 0,11 s | unter 0,07 s | unter 0,03 s |

Erstes und letztes Sample sind exakt 0, es gibt keine nicht endlichen Werte, der Gleichanteil liegt unter 3·10⁻⁵.

## Grenzen

- Ein Ton läuft immer auf einer Saite, Saitenwechsel und mitschwingende leere Saiten fehlen.
- Der Korpus ist für alle Tonhöhen derselbe lineare Filter, der Wolfton fehlt.

## Quellen

- J. C. Schelleng: The bowed string and the player. JASA 53(1), 1973.
- J. Woodhouse: The acoustics of the violin: a review. Reports on Progress in Physics 77, 2014.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- M. E. McIntyre, R. T. Schumacher, J. Woodhouse: On the oscillations of musical instruments. JASA 74(5), 1983.
