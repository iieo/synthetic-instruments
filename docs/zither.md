# Zither

`instruments/zither.mjs` ist eine Konzertzither in Münchner Stimmung, wie sie in der alpenländischen Volksmusik gespielt wird. Sie liegt flach auf dem Tisch. Über einem Griffbrett mit Bünden laufen fünf Melodiesaiten, die der Daumen mit einem Metallring zupft. Daneben liegen die freien Saiten ohne Griffbrett: Begleitsaiten, Bässe und Kontrabässe, die die übrigen Finger der rechten Hand leer anzupfen. Alle Saiten, die gerade nicht gespielt werden, klingen über den Steg leise mit.

```js
import { render, meta } from './instruments/zither.mjs';
// meta.presets: ['melody', 'accompaniment', 'chord'], meta.range: [32, 98]
// meta.ranges: { melody: [48, 98], accompaniment: [32, 67], chord: [44, 67] }
const tune = render({ midi: 76, preset: 'melody', velocity: 0.8, duration: 0.5 });
const bass = render({ midi: 48, preset: 'accompaniment', velocity: 0.7 });
const chord = render({ midi: 55, preset: 'chord', chord: 'seventh' }); // G7 auf den Begleitsaiten
```

Saitenmodell und Resonatoren kommen aus `instruments/strings-plucked/`, die gemeinsamen Bausteine der Chorinstrumente aus `instruments/mandolin/course.mjs`.

## Saiten

**Melodiesaiten.** Von der Bassseite: c (umsponnen), g (umsponnen), d1 (Stahl), a1 (Messing), a1 (Stahl). Mensur 43 cm, 29 Bünde, also bis d7 auf der höchsten Saite (MIDI 98). Ohne `string` liegt ein Ton auf der höchsten Saite, deren leerer Ton nicht über ihm liegt, wobei die Messingsaite nur auf ausdrücklichen Wunsch gespielt wird. Messing verliert die Höhen schneller als Stahl, ihr Höhen-T60 ist auf 65 % gesetzt.

**Freie Saiten.** Zwölf Begleitsaiten im Quintenzirkel decken eine Oktave ab (gis bis g1, MIDI 56 bis 67), die Bässe liegen eine Oktave tiefer (44 bis 55), die Kontrabässe noch eine (32 bis 43). Jede freie Saite hat ihre eigene Länge und Steifigkeit: Begleitsaiten 42 cm aus Stahl (`B = 4·10⁻⁵`), Bässe 48 cm umsponnen (`B = 1,1·10⁻⁴`), Kontrabässe 52 cm (`B = 1,6·10⁻⁴`).

Jede gespielte Saite ist eine Wellenleiter-Schleife mit Verlust-Tiefpass, drei Steifigkeits-Allpässen und einem Bruchteil-Allpass, der die Phasenverzögerung bei `f0` exakt auf `SR / f0` bringt, in zwei Polarisationen (siehe `plucked-strings.md`). Die Stahlsaiten klingen lang: T60 beim Grundton 8 s bei 131 Hz und 3,5 s bei 880 Hz, bei 5 kHz 1,6 bis 1 s, bei umsponnenen Saiten weniger. Nach `duration` dämpft die Hand mit T60 0,15 s ab.

## Anschlag

| Preset | Was gezupft wird | Zupfstelle vom Steg | Kontakt |
|---|---|---|---|
| `melody` | Melodiesaite mit dem Zitherring am Daumen | 5,5 cm | 1,5 mm Metall |
| `accompaniment` | eine freie Saite mit der Fingerkuppe | 8 cm | 10 mm, 0,2 ms Ablösung |
| `chord` | drei oder vier Begleitsaiten zugleich | 8 cm | 10 mm, 0,2 ms Ablösung |

Die Saite wird zu einem Dreieck ausgelenkt, dessen Steigung als eine Periode Rechteck in die Schleife geht, geglättet über die Kontaktbreite. Der Zitherring liegt dicht am Steg und ist hart, daher der helle, metallische Melodieton. Sein Abgleiten gibt 1,5 ms Rauschen um 5,2 bis 6,7 kHz, die Fingerkuppe 3 ms um 2,2 kHz.

Bei `chord` ist `midi` der Grundton, nur die Tonklasse zählt. Jeder Akkordton liegt auf der Begleitsaite dieser Tonklasse, die Lage ergibt sich damit von selbst:

```
Begleitsaite(pc) = 56 + ((pc − 56) mod 12)
```

Die Finger ziehen fast gleichzeitig, je Saite 1 bis 3 ms versetzt.

## Mitklingende Saiten

Alle freien Saiten und die vier tiefen Melodiesaiten liegen auf demselben Steg. Was die gespielte Saite in den Steg schickt, treibt sie an, und sie antworten auf ihren eigenen Teiltönen. Jede nicht gespielte Saite ist hier eine Reihe schmaler Resonatoren auf ihren ersten fünf Teiltönen unter 2,6 kHz, mit der Güte aus ihrer Abklingzeit:

```
Q = π f T60 / ln(1000),   T60 von 5 s bei 131 Hz bis 2,5 s bei 880 Hz
```

Die Verstärkung fällt wie `1/h` mit dem Teilton `h` und ist mit `resonance` skaliert (Standard 0,5). Dieser Nachhall gehört zum Klang der Zither: Ein Ton, dessen Obertöne auf freie Saiten treffen, bekommt einen leisen Schimmer, der nach dem Abdämpfen der gespielten Saite noch nachklingt. Der Puffer hat deshalb 0,6 s Ausklang, die letzten 150 ms werden auf null geblendet.

## Korpus

Flacher Kasten aus Fichte mit Schallloch, auf einen Tisch gestellt. Der Tisch gibt dem Boden Masse und etwas Dämpfung, die tiefen Moden liegen dichter als bei einer Gitarre: 170, 235, 310, 395, 480, 610, 780 und 960 Hz (geschätzt), darüber pseudozufällige, schwächere Moden von 1,05 bis 7,5 kHz. Parallel geschaltete Zwei-Pol-Resonatoren, dazu 45 % der Stegkraft direkt. Hochpass zweiter Ordnung bei 110 Hz, Hochpass erster Ordnung bei 1 kHz als Neigung nach oben, Tiefpass bei 9 kHz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | je Preset, siehe `meta.ranges` | 69 | Tonhöhe; bei `chord` der Grundton |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel und Helligkeit |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, danach 0,6 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,5 Cent), Zupfstelle, Kontaktbreite, Abklingzeit, Akkordtiming |
| `preset` | `melody`, `accompaniment`, `chord` | `melody` | Melodie, freie Saite oder Begleitakkord |
| `chord` | `major`, `minor`, `seventh` | `major` | Akkord bei `chord` |
| `resonance` | 0 bis 1 | 0,5 | Stärke der mitklingenden Saiten, 0 schaltet sie ab |
| `string` | 0 bis 4 | siehe oben | Melodiesaite 0 (c) bis 4 (a1 Stahl), Bund 0 bis 29, nur bei `melody` |

Werte außerhalb des Bereichs werden auf den Rand des jeweiligen Presets gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset, ein unbekannter Akkord, eine Saite, auf der der Ton nicht liegt, oder `string` bei einer freien Saite ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über jeden Halbton jedes Presets mit drei Seeds und Velocity 0,3 und 1, Notenlänge 1,5 s (666 Töne). Die Stimmung ist die Spektralspitze des Grundtons zwischen 0,1 und 1,4 s (Blackman-Harris-Fenster), bei Velocity 1 mit zwei Seeds je Halbton.

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `melody` −3,0, `accompaniment` −3,1, `chord` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, Seed 1) | −5,6 bis −5,7 dBFS je Preset |
| Stimmung | `melody` höchstens 1,3 Cent, `accompaniment` höchstens 1,0 Cent |
| Größter Sprung von Sample zu Sample | 0,27 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 4·10⁻⁵ |
| Rechenzeit für einen 1 s langen Ton | 90 bis 140 ms, davon ein Drittel bis die Hälfte für die mitklingenden Saiten |
| Hörbeispiel `demos/zither.mjs` | 26,9 s, Spitze −3,0 dBFS, RMS −21,4 dBFS |

## Grenzen

- Die mitklingenden Saiten sind lineare Resonatoren und wirken nicht auf die gespielte Saite zurück.
- Die Münchner Stimmung ist vereinfacht: jede Tonklasse hat genau eine Begleitsaite, einen Bass und einen Kontrabass. Echte Instrumente haben weniger Kontrabässe, dafür manchmal zusätzliche Saiten.
- Kein Flageolett und kein Gleiten auf dem Griffbrett.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
