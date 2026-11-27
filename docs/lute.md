# Laute

`instruments/lute.mjs` ist eine sechschörige Renaissancelaute in G: G2, C3, F3, A3, D4, g4. Die Saiten sind aus Darm, der Korpus ist ein gewölbter Rücken aus dünnen Spänen mit einer flachen Fichtendecke und einer geschnitzten Rosette als Schallloch. Die drei tiefen Chöre haben neben der Hauptsaite eine Oktavsaite, D und A sind Paare im Einklang, der oberste Chor ist eine einzelne Saite, die Chanterelle.

```js
import { render, meta } from './instruments/lute.mjs';
// meta.presets: ['finger', 'ponticello', 'muted'], meta.range: [43, 77]
const note = render({ midi: 50, velocity: 0.7, duration: 1.5, preset: 'finger' });
```

Saitenmodell und Resonatorbank kommen aus `instruments/strings-plucked/`, die gemeinsamen Bausteine der Chorinstrumente aus `instruments/mandolin/course.mjs`.

## Chöre

| Chor | Ton | Saiten |
|---|---|---|
| 0 | G2 | Hauptsaite und Oktavsaite G3 |
| 1 | C3 | Hauptsaite und Oktavsaite C4 |
| 2 | F3 | Hauptsaite und Oktavsaite F4 |
| 3 | A3 | zwei Saiten im Einklang |
| 4 | D4 | zwei Saiten im Einklang |
| 5 | g4 | eine Saite |

Mensur 60 cm, zehn Bünde. Jede Saite ist eine Wellenleiter-Schleife mit Verlust-Tiefpass, zwei Steifigkeits-Allpässen und einem Bruchteil-Allpass für die exakte Stimmung, in zwei Polarisationen (siehe `plucked-strings.md`). Darm hat einen Elastizitätsmodul von etwa 5 GPa, `B = π³ E d⁴ / (64 T L²)` liegt deshalb auch bei den dicken Bässen nur bei 2,2·10⁻⁵, bei der Chanterelle bei 0,9·10⁻⁵ und bei den dünnen Oktavsaiten ebenfalls bei 0,9·10⁻⁵.

Einklangspaare sind um 0,5 bis 1,5 Cent gegeneinander verstimmt, symmetrisch um den Sollton. Bei den Oktavchören liegt die dünne Saite auf der Seite, von der der Finger kommt: sie klingt zuerst, die Hauptsaite 2 bis 5 ms später. Die Oktavsaite ist leichter und wird bei gleicher Fingerkraft schwächer ausgelenkt (Faktor 0,7). Gerade sie gibt den Bässen der Laute ihren hellen, durchsichtigen Klang.

Darm dämpft stark, besonders in den Höhen: T60 beim Grundton 4,5 s bei 98 Hz und 2,5 s bei 392 Hz, bei 2,2 kHz nur 0,6 bis 0,5 s.

## Anschlag

Gespielt wird mit der Fingerkuppe, ohne Nagel. Die Saite wird zu einem Dreieck ausgelenkt, dessen Steigung als eine Periode Rechteck in die Schleife geht, geglättet über Kontaktbreite und Ablösezeit:

| Preset | Zupfstelle vom Steg | Kontakt | Ablösung | Weitere Änderungen |
|---|---|---|---|---|
| `finger` | 12 cm, nahe der Rosette | 12 mm | 0,25 ms | Tiefpass 5 kHz |
| `ponticello` | 3,5 cm | 7 mm | keine | Höhen-T60 bei 2,6 kHz statt 2,2 kHz, Tiefpass 6,5 kHz |
| `muted` | 10 cm | 12 mm | 0,3 ms | Handballen am Steg: T60 auf 14 % (Höhen 40 %), Tiefpass 2,6 kHz |

Die Zupfstelle streut je Ton um ±12 %. Weil sie in Zentimetern fest ist, wandert ihr Anteil an der schwingenden Länge mit dem Bund nach oben. Bei leisem Anschlag wird der Kontakt bis doppelt so breit. Das Abgleiten der Fingerkuppe ist ein leises, 3 ms langes Rauschen um 2 bis 2,8 kHz.

## Korpus

Die Decke ist dünn und leicht, der Rücken aus Spänen steif. Die Moden der Decke sind deshalb weniger gedämpft als bei einer Gitarre, und die Luftmode der Rosette liegt tief: 118 Hz (Q 12), Deckenmoden bei 205, 270, 345, 430, 560, 700, 880 und 1100 Hz, darüber schwächere, pseudozufällige Moden von 1,2 bis 5 kHz. Die Werte sind geschätzt: großes Luftvolumen hinter einer kleinen Rosette gibt eine tiefe Luftmode, die leichte Decke viele schwach gedämpfte Moden darüber. Parallel geschaltete Zwei-Pol-Resonatoren, dazu 30 % der Stegkraft direkt. Hochpass zweiter Ordnung bei 95 Hz, Hochpass erster Ordnung bei 700 Hz als Neigung nach oben, dann der Tiefpass des Presets.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 43 bis 77 | 57 | Tonhöhe, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel, Helligkeit und den Abstand der Saiten im Chor |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, danach 0,3 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,5 Cent), Verstimmung im Chor, Zupfstelle, Kontaktbreite, Abklingzeit |
| `preset` | `finger`, `ponticello`, `muted` | `finger` | Anschlag |
| `pluckPosition` | 0,02 bis 0,98 | aus dem Preset | Zupfstelle als Anteil der Länge vom Steg, über 0,5 wie `1 - x` |
| `course` | 0 bis 5 | höchster passender Chor | Chor 0 (G2) bis 5 (g4), Bund 0 bis 10 |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset oder ein Chor, auf dem der Ton nicht liegt, ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über jeden Halbton jedes Presets mit drei Seeds und Velocity 0,3 und 1, Notenlänge 1,5 s (630 Töne). Die Stimmung ist die Spektralspitze des Grundtons zwischen 0,1 und 1,4 s (Blackman-Harris-Fenster), bei Velocity 1 mit zwei Seeds je Halbton.

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `finger` −3,0, `ponticello` −3,0, `muted` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, Seed 1) | −4,0 bis −4,5 dBFS je Preset |
| Stimmung | 95 % unter 3,0 Cent, höchstens 5,1 Cent. Die Ausreißer liegen auf Chören im Einklang, deren Saiten schweben: der zweite Teilton liegt dort innerhalb von 0,3 Cent |
| Größter Sprung von Sample zu Sample | 0,34 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 4·10⁻⁵ |
| Rechenzeit für einen 1 s langen Ton | 38 bis 50 ms |
| Hörbeispiel `demos/lute.mjs` | 35,3 s, Spitze −3,0 dBFS, RMS −26,0 dBFS |

## Grenzen

- Nur sechs Chöre. Spätere Lauten haben bis zu 13 Chöre mit Basssaiten neben dem Griffbrett.
- Die Saiten eines Chors klingen unabhängig ab, es gibt keine Kopplung über den Steg und kein Mitschwingen anderer Chöre.
- Das Stimmungssystem ist gleichstufig. Historische Bünde aus Darm, die viele Lautenisten mitteltönig legen, sind nicht nachgebildet.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998 (Lauteninstrumente, Darmsaiten).
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- D. Poulton: A Tutor for the Renaissance Lute. Schott 1991 (Besaitung und Spielweise).
