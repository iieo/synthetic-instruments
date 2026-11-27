# Erhu

`instruments/erhu.mjs` ist eine Erhu, die zweisaitige chinesische Kniegeige. Die Saiten (D4 und A4) laufen vom Wirbelkasten über einen kleinen Steg auf einer gespannten Schlangenhaut, die die Vorderseite eines sechseckigen Resonanzrohrs aus Holz verschließt. Das Bogenhaar ist zwischen den beiden Saiten eingefädelt. Ein Griffbrett gibt es nicht: die Finger drücken die Saite frei in der Luft, dadurch gleiten sie leicht von Ton zu Ton und das Vibrato kommt aus dem Druck des Fingers.

```js
import { render, renderPhrase, meta } from './instruments/erhu.mjs';
// meta.presets: ['arco', 'slide', 'deep-vibrato'], meta.range: [62, 93]
const note = render({ midi: 74, velocity: 0.7, duration: 2, preset: 'slide' });
```

```
node demos/erhu.mjs   # schreibt out/erhu.wav
```

Der Code liegt in `instruments/erhu/phrase.mjs`. Saite und Reibung am Bogen kommen aus `instruments/strings-bowed/engine.mjs` (siehe `docs/bowed-strings.md`), der Korpus wird mit `makeBody` aus `instruments/strings-bowed/body.mjs` gebaut.

## Saite und Bogen

Die gestrichene Saite ist derselbe Wellenleiter wie bei Violine und Cello: zwei Abschnitte zwischen Steg, Bogen und Griffstelle, am Bogenpunkt die hyperbolische Reibungskennlinie

```
μ(Δv) = sign(Δv) · (μd + (μs − μd) · v0 / (v0 + |Δv|)),   μs = 0,85, μd = 0,3
```

mit Torsionswellen als zweiter, verlustreicher Impedanz. Die Erhu wird nah am Resonanzkörper gestrichen, die Bogenposition ist `β = 0,09`. Für kurze Saitenlängen sinkt die Bogenkraft bis auf die Hälfte (ab 300 Hz, über 2,5 Oktaven), sonst wird die Bewegung unsauber und die Tonhöhe sackt ab. Eine feste Korrektur von +2,5 Cent übernimmt die Rolle des Gehörs, weil die Reibung bei dieser Bogenposition den Ton leicht erniedrigt.

## Gleiten und Vibrato

Die Tonhöhe ist eine Kurve pro Sample, die Griffseite des Wellenleiters folgt ihr mit Lagrange-Interpolation dritter Ordnung. Ein Gleiten von der Tonhöhe `m0` zur Zieltonhöhe `m1` in der Zeit `T` folgt

```
m(t) = m0 + (m1 − m0) · (1 − (1 − s(t/T))^1,6),   s(x) = 3x² − 2x³
```

der Finger beschleunigt also in den Zielton hinein und setzt weich auf. Das Vibrato der Erhu (Rou Xian) entsteht durch wechselnden Fingerdruck, ohne Griffbrett schwingt es weiter als bei der Violine:

| Preset | Gleiten | Vibrato |
|---|---|---|
| `arco` | nein | ±24 Cent, 6,0 Hz, ab 0,25 s |
| `slide` | von einer kleinen Terz darunter in 0,22 s (höchstens 40 % der Notenlänge) | ±26 Cent, 6,0 Hz |
| `deep-vibrato` | nein | ±48 Cent, 6,6 Hz, ab 0,08 s |

Beim tiefsten Ton D4 beginnt das Gleiten höchstens an der leeren Saite. Die Tiefe des Vibratos streut pro Note um ±15 % und schwankt langsam.

## Resonanzkörper

Die Schlangenhaut ist eine gespannte Membran. Ihre Moden folgen den Nullstellen der Besselfunktionen, im Verhältnis 1 : 1,59 : 2,14 : 2,30 : 2,65 : 2,92 : 3,16 : 3,50 zur Grundmode bei 520 Hz. Der Steg steht nicht in der Mitte der Haut, deshalb werden auch die unsymmetrischen Moden angeregt. Die Haut dämpft stark, die Güten liegen bei 10 bis 24. Dazu kommt die Luftsäule im Rohr, das vorne von der Haut verschlossen und hinten offen ist: zwei breite Moden bei 690 Hz und 2,05 kHz. Ab 1,9 kHz liegen 22 schwächere, dichte Moden bis 8 kHz. Zwei Hochpässe zweiter Ordnung bei 300 Hz bilden nach, dass der kleine Körper tiefe Frequenzen kaum abstrahlt. Der Klang wird dadurch nasal und heller als bei der Violine, deren Holzkorpus bei 275 Hz und 470 bis 550 Hz die stärksten Moden hat. Grundmode der Haut und Länge des Rohrs sind aus Größe und Bauweise geschätzt, keine Messung an einem bestimmten Instrument.

## Phrasen

```js
renderPhrase({
  seed: 1,
  notes: [
    { midi: 69, dur: 1.2, vel: 0.4, velEnd: 0.7, from: 2, slide: 0.2, vib: { cents: 26, rate: 6, delay: 0.2 } },
    { midi: 74, dur: 1.0, vel: 0.7, slur: true, slide: 0.24 },  // im selben Bogenstrich hinaufgleiten
    { midi: null, dur: 0.3 },                                   // Pause
  ],
});
```

`slur` verbindet eine Note mit dem vorigen Bogenstrich, sonst wechselt der Bogen die Richtung. `slide` ist die Zeit des Gleitens vom vorigen Ton, `from` der Abstand in Halbtönen unter dem ersten Ton, von dem aus er angeglitten wird. `vib` gibt Tiefe, Rate und Einsatz des Vibratos, ohne `vib` gibt es keins.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 62 bis 93 | 69 | Zieltonhöhe, ganzzahlig |
| `velocity` | 0,02 bis 1 | 0,8 | Bogengeschwindigkeit |
| `duration` | 0,05 bis 20 s | 1 | Länge des Bogenstrichs |
| `seed` | Zahl | 1 | Vibrato, Bogenrauschen |
| `preset` | `arco`, `slide`, `deep-vibrato` | `arco` | Spielweise |
| `vibrato` | `on`, `off` | `on` | Vibrato des Presets an oder aus |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Eine Zahl, die nicht endlich ist, ein unbekanntes Preset oder ein anderer Wert als `on`/`off` ergibt einen Fehler. Ausgabe ist mono mit 48 kHz.

## Messwerte

Jeder Halbton von 62 bis 93, Velocity 0,3, 0,8 und 1, Seeds 1 und 2, Notenlänge 1 s, Stimmung ohne Vibrato nach dem Gleiten gemessen (0,5 bis 0,95 s):

| Messgröße | Arco | Slide | Deep vibrato |
|---|---|---|---|
| Lautester Ton bei Velocity 1 | −5,5 dBFS | −5,9 dBFS | −5,5 dBFS |
| Größter Sprung von Sample zu Sample | 0,088 | 0,086 | 0,087 |
| Stimmung | höchstens 4,4 Cent | höchstens 5,0 Cent | höchstens 4,4 Cent |
| Rechenzeit für einen Ton von 1 s | unter 0,13 s | unter 0,13 s | unter 0,13 s |

Erstes und letztes Sample sind exakt 0, es gibt keine nicht endlichen Werte, der Gleichanteil liegt unter 10⁻¹².

## Grenzen

- Die zweite Saite schwingt nicht mit, und das Bogenhaar streift sie nicht.
- Die Membran ist ein linearer Filter. Die Abhängigkeit der Hautspannung von Feuchte und Temperatur, die bei echten Instrumenten den Wolfton verschiebt, fehlt.
- Sondertechniken wie das Pferdewiehern (schnelles Gleiten mit Flageolett) gibt es nicht.

## Quellen

- P. M. Morse: Vibration and Sound. McGraw-Hill 1948 (Moden der Kreismembran).
- J. Woodhouse, P. M. Galluzzo: The bowed string as we know it today. Acta Acustica 90, 2004.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
