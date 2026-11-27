# Oud

`instruments/oud.mjs` ist eine arabische Kurzhalslaute. Ein tiefer, aus Spänen gebauter Schalenkorpus trägt eine dünne Fichtendecke mit drei Rosetten. Der Hals hat keine Bünde, die Finger greifen direkt auf dem Griffbrett und können frei zwischen den Tönen gleiten. Die Saiten laufen bis auf die tiefste paarweise in Chören. Gezupft wird mit der Risha, einem langen, biegsamen Plektrum, früher eine Adlerfeder, heute meist Kunststoff. Weil es keine Bünde gibt, spielt die Oud auch die Vierteltöne der arabischen Maqamat.

```js
import { render, meta } from './instruments/oud.mjs';
// meta.presets: ['risha', 'warm', 'muted'], meta.maqams: ['none', 'rast', 'bayati', 'saba', 'sikah']
// meta.range: [36, 77]
const note = render({ midi: 64, maqam: 'bayati', duration: 2, slide: -1, vibrato: 20 });
// E im Maqam Bayati auf D: klingt einen Viertelton tiefer, als E halb-erniedrigt
```

Saitenschleife und Verlustfilter kommen aus `instruments/koto/varloop.mjs`, Anregung und modaler Korpus aus `instruments/strings-plucked/`.

## Saiten und Chöre

Arabische Stimmung, von tief nach hoch: C2 einzeln, dann F2, A2, D3, G3 und C4 als Doppelchöre. Mensur 61 cm. Ohne `course` spielt der höchste Chor, dessen offener Ton nicht über der Note liegt. Gegriffen wird bis 17 Halbtöne über dem offenen Chor, so reicht der Tonumfang von C2 bis F5.

Jede Saite ist eine Wellenleiter-Schleife mit doppelter Abtastrate (96 kHz): eine Verzögerung, gelesen an gebrochener Stelle mit Lagrange-Interpolation dritter Ordnung, und ein Verlust-Tiefpass `g (1 - a) / (1 - a z⁻¹)`. Die Leselänge `fs / f(t) - τ_LP` wird in jedem Sample neu gesetzt, damit Gleiten und Vibrato stimmen. Ein Chor besteht aus zwei solchen Schleifen, um ±0,2 bis ±0,6 Cent gegeneinander verstimmt. Die Risha erreicht die zweite Saite 0,4 bis 1,6 ms später und mit 80 bis 100 % der Kraft. Die beiden Saiten schweben langsam gegeneinander, das gibt den Chorklang.

Die Abklingzeit am Grundton ist 5 s bei 65 Hz und 2,4 s bei 520 Hz, bei 3,5 kHz 0,5 und 0,35 s (Darm- oder Nylonsaiten). Eine gegriffene Saite liegt auf der weichen Fingerkuppe statt auf einem Metallbund, deshalb klingt sie kürzer: Grundton mal 0,85, Höhen mal 0,7.

## Maqam und Mikrotöne

Ein Maqam legt fest, welche Stufen einen Viertelton tiefer klingen als die gleichstufige Taste. Gespielt wird mit den Tasten der normal notierten Töne, also die Taste E für E halb-erniedrigt. `tonic` ist die Taste des Grundtons, ihre Tonklasse zählt, die Oktave nicht.

| `maqam` | Grundton (Standard) | Tonleiter | Stufen einen Viertelton tiefer, Halbtöne über `tonic` |
|---|---|---|---|
| `none` | | gleichstufig | keine |
| `rast` | C (60) | C D E♭̸ F G A B♭̸ C | 4, 11 |
| `bayati` | D (62) | D E♭̸ F G A B♭ C D | 2 |
| `saba` | D (62) | D E♭̸ F G♭ A B♭ C D | 2 |
| `sikah` | E (64) | E♭̸ F G A B♭̸ C D | 0, 7 |

Halb-erniedrigt heißt hier genau 50 Cent tiefer. In der Praxis liegen diese Stufen je nach Region und Maqam etwas höher oder tiefer, etwa 30 bis 70 Cent unter dem Ganzton. Dafür gibt es `cents` (−100 bis 100): ein Versatz, der zu jeder Note dazukommt, auch zusammen mit einem Maqam. G♭ in Saba und B♭ in Bayati sind normale Tasten und klingen gleichstufig.

## Gleiten und Vibrato

`slide` lässt den Ton aus bis zu 7 Halbtönen Abstand in die Zielhöhe gleiten (negativ von unten), über `slideTime` Sekunden mit Kosinusform. `vibrato` ist die Tiefe in Cent (0 bis 50): ein Sinus mit 5,2 bis 6 Hz, der nach 0,25 s beginnt und über 0,4 s auf volle Tiefe wächst. Beides ändert nur die Leselänge der Schleife, die Saite schwingt dabei weiter.

## Anschlag

Die Risha lenkt die Saite als Dreieck aus. Was der Steg spürt, ist die Steigung der Saite, eine Periode davon wird in die Schleife gespeist und über die Kontaktbreite geglättet. Dazu kommen 3 ms Rauschen als Kratzen der Feder und ein kurzer, bandpassgefilterter Klick (2,6 bis 3,6 kHz) direkt in den Korpus.

| Preset | Anschlagstelle vor dem Steg | Kontakt | Klick | Abklingen | Tiefpass |
|---|---|---|---|---|---|
| `risha` | 10 cm | 2,5 mm | 0,3 | wie oben, Höhen bei 3,5 kHz | 8 kHz |
| `warm` | 17 cm, über den Rosetten | 5 mm | 0,12 | Höhen mal 0,8, bei 3 kHz | 8 kHz |
| `muted` | 10 cm, Handkante am Steg | 3 mm | 0,25 | Grundton mal 0,25, Höhen mal 0,2 bei 1,5 kHz | 2,6 kHz |

Leiser Anschlag verbreitert den Kontakt bis auf das Doppelte, das nimmt Höhen weg. Die Anschlagstelle streut um ±15 %.

## Korpus

Der Schalenkorpus ist groß und tief, seine Luftmode liegt tief. Modelliert ist er als Parallelbank aus Zwei-Pol-Resonatoren: Luftmode bei 98 Hz (Güte 7), Deckenmoden bei 165, 235, 320, 430, 560, 720 und 920 Hz mit Güten von 9 bis 20, darüber ein fester, pseudozufälliger Satz schwächerer Moden bis 5,5 kHz. Ein Hochpass erster Ordnung bei 300 Hz für die Abstrahlung der Decke, ein Hochpass bei 55 Hz und ein Tiefpass bei 8 kHz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 77 | 57 | Taste, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke |
| `duration` | 0 bis 30 s | 1,5 | Zeit bis zum Abdämpfen, danach 0,3 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,6 Cent), Chorverstimmung, Anschlagstelle, Abklingzeit |
| `preset` | `risha`, `warm`, `muted` | `risha` | Spielweise |
| `maqam` | siehe Tabelle | `none` | Vierteltöne |
| `tonic` | 0 bis 127 | je Maqam | Taste des Grundtons |
| `cents` | −100 bis 100 | 0 | freier Versatz in Cent |
| `course` | 0 bis 5 | automatisch | Chor, 0 ist der tiefe einzelne |
| `slide` | −7 bis 7 | 0 | Gleiten in den Ton, Startabstand in Halbtönen |
| `slideTime` | 0,01 bis 3 s | 0,15 | Dauer des Gleitens |
| `vibrato` | 0 bis 50 | 0 | Vibratotiefe in Cent |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset oder ein unbekannter Maqam ergeben einen Fehler mit dem Namen des Parameters, ebenso eine Note, die auf dem gewählten Chor nicht greifbar ist. `maqamOffset(midi, maqam, tonic)` gibt den Versatz einer Taste in Halbtönen zurück. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über alle drei Presets, jeden zweiten Halbton von 36 bis 76, Velocity 0,2, 0,6 und 1, zwei Seeds, ohne Maqam, mit `rast` und mit Gleiten um 2 Halbtöne samt Vibrato von 30 Cent (1134 Töne):

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `risha` −2,8, `warm` −2,6, `muted` −3,0 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, jeder Halbton) | −5,5 bis −5,9 dBFS je Preset |
| Größter Sprung von Sample zu Sample | 0,24 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 5·10⁻⁵ |
| Stimmung `risha` und `warm` (Spektralspitze 0,1 bis 2,5 s, jeder Halbton, drei Seeds) | höchstens 2,3 Cent |
| Stimmung `muted` | höchstens 5 Cent |
| Viertelton im Maqam (`rast` auf C, `bayati`, `saba` auf D, `sikah` auf E) | 50 Cent tief, auf 1 Cent genau |
| `cents: −30` | 30 Cent tief, auf 0,2 Cent genau |
| Rechenzeit für einen 1 s langen Ton | 0,03 s |
| Hörbeispiel `demos/oud.mjs` | −21,2 LUFS, Spitze −3,0 dBFS |

Die beiden Saiten eines Chors schweben gegeneinander. Über ein kurzes Fenster von 0,25 bis 1 s gemessen, verschiebt die Schwebung die Spektralspitze um bis zu 4 Cent, über 2,4 s gemittelt bleibt sie unter 2,3 Cent. Bei `muted` klingt der Ton so kurz, dass sein Maximum im Spektrum breit wird und Korpusmoden und Tiefpass es um einige Cent verschieben.

## Grenzen

- Die Saite ist ohne Steifigkeit gerechnet, bei Darm und Nylon ist die Inharmonizität klein.
- Die beiden Saiten eines Chors sind nicht miteinander gekoppelt; den Energieaustausch über den Steg gibt es nicht.
- Ein Risha-Tremolo auf einer Note gibt es nicht als eigenes Preset.

## Quellen

- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- T. I. Laakso, V. Välimäki, M. Karjalainen, U. K. Laine: Splitting the unit delay. IEEE Signal Processing Magazine 13(1), 1996.
- G. Weinreich: Coupled piano strings. Journal of the Acoustical Society of America 62(6), 1977 (Schwebung paarweiser Saiten).
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998 (Laute, Korpusmoden).
- H. H. Touma: The Music of the Arabs. Amadeus Press 1996 (Maqamat, Vierteltöne).
