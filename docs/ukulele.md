# Ukulele

`instruments/ukulele.mjs` ist eine Konzert-Ukulele mit vier Saiten aus Fluorcarbon. Gestimmt ist sie re-entrant: g4, c4, e4, a4, in Spielreihenfolge von oben. Die g-Saite liegt also höher als die c-Saite daneben. Ein Schlag läuft deshalb nicht von tief nach hoch, sondern hoch, tief, mittel, hoch, und genau das macht den hellen, kompakten Akkordklang aus.

```js
import { render, meta } from './instruments/ukulele.mjs';
// meta.presets: ['finger', 'strum', 'chunk'], meta.range: [60, 84]
const note = render({ midi: 64, preset: 'finger', velocity: 0.7, duration: 0.8 });
const chord = render({ midi: 67, preset: 'strum', chord: 'seventh', direction: 'down' }); // G7
```

Saitenmodell und Resonatorbank kommen aus `instruments/strings-plucked/`, die gemeinsamen Bausteine der gezupften Chorinstrumente aus `instruments/mandolin/course.mjs`.

## Saiten

Mensur 38 cm, Bünde bis 15. Jede Saite ist eine Wellenleiter-Schleife mit Verlust-Tiefpass, zwei Steifigkeits-Allpässen und einem Bruchteil-Allpass für die exakte Stimmung, in zwei Polarisationen (siehe `plucked-strings.md`). Fluorcarbon hat einen Elastizitätsmodul von etwa 6 GPa, die Steifigkeit `B = π³ E d⁴ / (64 T L²)` ist mit 1,6·10⁻⁵ bis 3·10⁻⁵ klein.

Die Saiten sind leicht und der Korpus klein, beides nimmt der Saite schnell Energie ab: T60 beim Grundton 3 s bei 262 Hz und 1,8 s bei 880 Hz, bei 3 kHz nur 0,8 bis 0,6 s. Das ist der kurze, weiche Ton der Ukulele, deutlich kürzer und dunkler als bei der Nylongitarre.

Ein Einzelton liegt auf der Saite, auf der er den kleinsten Bund braucht. So spielt `midi: 67` die leere g-Saite und nicht den dritten Bund der e-Saite.

## Anschlag

Die Saite wird zu einem Dreieck ausgelenkt, dessen Steigung als eine Periode Rechteck in die Schleife geht (siehe `plucked-strings.md`). Geglättet wird über die Kontaktbreite, umgerechnet über die Wellengeschwindigkeit `c = 2 L f0`, plus eine Ablösezeit:

| Preset | Zupfstelle vom Steg | Kontakt | Ablösung |
|---|---|---|---|
| `finger` | 11 cm, Fleisch von Daumen oder Finger | 12 mm | 0,3 ms |
| `strum`, `chunk` | 13 cm, Fingernagel | 4 mm | keine |

Bei leisem Anschlag wird der Kontakt bis doppelt so breit. Der Nagel gibt dazu 3 ms bandpassgefiltertes Rauschen um 2,6 bis 3,8 kHz auf den Steg.

## Schlag und Akkord

Bei `strum` und `chunk` ist `midi` der Grundton eines Akkords, nur seine Tonklasse zählt. Jede Saite nimmt den tiefsten Bund, auf dem ein Akkordton liegt:

```
Bund(s) = min { f ≥ 0 : (offen(s) + f − Grundton) mod 12 ∈ Akkord }
```

Das ergibt die üblichen Griffe in der ersten Lage: C 0003, F 2010, G 0232, Am 2000, G7 0212, C7 0001. `chord` wählt Dur, Moll oder Septakkord (`major`, `minor`, `seventh`).

Der Finger trifft die Saiten nacheinander. Über alle vier vergehen bei voller Stärke etwa 22 ms, bei leisem Anschlag etwa 46 ms, je Saite gestreut. Beim Aufschlag (`direction: 'up'`) läuft die Reihenfolge umgekehrt, etwas schneller und leiser, und die Anregung hat das umgekehrte Vorzeichen. Jede folgende Saite bekommt 8 % weniger als die vorige, weil der Finger Schwung verliert.

`chunk` ist derselbe Schlag, nur legt die Greifhand 35 ms später die Finger auf: zusätzlicher Verlust mit T60 0,04 s auf allen Saiten. Das Aufsetzen der Hand ist ein 8 ms langer, dumpfer Rauschstoß um 900 Hz. Übrig bleibt der perkussive Chop auf der Zählzeit. `duration` spielt hier keine Rolle.

## Korpus

Kleiner Korpus aus Schichtholz: Luftmode bei 280 Hz, Deckenmoden bei 420, 520, 700, 900 und 1150 Hz, darüber schwächere, pseudozufällige Moden von 1,25 bis 5 kHz. Alle als Zwei-Pol-Resonatoren parallel, dazu 35 % der Stegkraft direkt. Hochpass zweiter Ordnung bei 200 Hz (unter der Luftmode strahlt der kleine Korpus kaum ab), Hochpass erster Ordnung bei 900 Hz als Neigung nach oben, Tiefpass bei 7 kHz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 60 bis 84 | 60 | Tonhöhe; bei `strum` und `chunk` der Grundton des Akkords |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel, Helligkeit und Tempo des Schlags |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, danach 0,3 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,5 Cent), Zupfstelle, Kontaktbreite, Abklingzeit, Schlagtiming |
| `preset` | `finger`, `strum`, `chunk` | `finger` | Einzelton, Akkordschlag oder abgedämpfter Schlag |
| `chord` | `major`, `minor`, `seventh` | `major` | Akkord bei `strum` und `chunk` |
| `direction` | `down`, `up` | `down` | Ab- oder Aufschlag |
| `string` | 0 bis 3 | Saite mit dem kleinsten Bund | Saite 0 (g) bis 3 (a), Bund 0 bis 15, nur bei `finger` |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset, ein unbekannter Akkord oder eine Saite, auf der der Ton nicht liegt, ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über jeden Halbton jedes Presets mit drei Seeds und Velocity 0,3 und 1, Notenlänge 1,5 s (450 Töne). Die Stimmung ist die Spektralspitze des Grundtons zwischen 0,1 und 1,4 s (Blackman-Harris-Fenster), bei Velocity 1 mit zwei Seeds je Halbton.

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `finger` −3,0, `strum` −3,0, `chunk` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, Seed 1) | `finger` −5,6, `strum` −5,8, `chunk` −8,3 dBFS |
| Stimmung (`finger`) | höchstens 1,2 Cent, 95 % unter 1,1 Cent |
| Größter Sprung von Sample zu Sample | 0,14 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 8·10⁻⁵ |
| Rechenzeit für einen 1 s langen Ton | 23 bis 24 ms Einzelton, 50 bis 61 ms Akkord |
| Hörbeispiel `demos/ukulele.mjs` | 32,1 s, Spitze −3,0 dBFS, RMS −20,7 dBFS |

## Grenzen

- Nur eine Bauform. Sopran und Tenor unterscheiden sich in Mensur und Korpus, Bariton auch in der Stimmung.
- Die Akkordgriffe sind immer die erste Lage. Barré und höhere Lagen gibt es nur über einzelne Töne mit `finger`.
- Die Saiten sind nicht über den Steg gekoppelt, es gibt kein Mitschwingen nicht angeschlagener Saiten.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- K. Karplus, A. Strong: Digital synthesis of plucked-string and drum timbres. Computer Music Journal 7(2), 1983.
