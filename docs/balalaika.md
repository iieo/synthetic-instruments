# Balalaika

`instruments/balalaika.mjs` ist eine Prim-Balalaika, die Melodiestimme der russischen Balalaika-Familie. Der Korpus ist ein flaches Dreieck aus Fichtendecke und gewölbtem Spanboden, etwa 45 cm breit, mit einem kleinen Schallloch. Drei Saiten auf 43,5 cm Mensur: zwei Nylonsaiten im Einklang auf E4 und eine Stahlsaite auf A4. Der Zeigefinger schlägt die Saiten mit dem Nagel an. Lange Töne hält die Spielerin mit dem Tremolo (Drobj), bei dem der Finger viele Male pro Sekunde abwechselnd nach unten und nach oben über die Saite streicht.

```js
import { render, meta } from './instruments/balalaika.mjs';
// meta.presets: ['strike', 'tremolo', 'pizzicato'], meta.range: [64, 93]
const note = render({ midi: 76, preset: 'tremolo', duration: 2, rate: 12 });
```

Saitenschleife, Anregung und modaler Korpus kommen aus `instruments/strings-plucked/`.

## Saiten

Töne von E4 bis G♯4 spielen die beiden E-Saiten zusammen, ab A4 die Stahlsaite, bis 24 Bünde darüber. Mit `string: 'e'` oder `'a'` wird die Saite fest gewählt.

Jede Saite ist eine Wellenleiter-Schleife mit zwei Polarisationen: eine koppelt stark an den Steg und klingt schneller ab (Abklingzeit mal 0,6), die andere schwach, 0,3 bis 0,8 Cent höher. Gestimmt wird die Schleife mit einem Allpass, so dass die ganze Schleife bei `f0` genau eine Periode Phasenlaufzeit hat.

| Saite | Material | Steifigkeit B (leer) | T60 Grundton | T60 bei fh |
|---|---|---|---|---|
| A | Stahl | 1,2·10⁻⁴, drei Allpässe | 1,9 s bei 440 Hz, 0,9 s bei 1760 Hz | 0,35 / 0,25 s bei 5,5 kHz |
| E | Nylon, zwei Saiten | 1,5·10⁻⁵, ohne Allpass | 1,3 s bei 330 Hz, 0,7 s bei 1320 Hz | 0,18 / 0,14 s bei 3,5 kHz |

Die Steifigkeit wächst mit dem Bund wie `B = B_leer · 2^(2 Bund / 12)`, weil die schwingende Länge kürzer wird. Die beiden E-Saiten sind 0,6 bis 1,8 Cent gegeneinander verstimmt, die zweite wird mit 90 % der Kraft angeschlagen. Sie schweben langsam gegeneinander.

## Anschlag und Tremolo

Jeder Schlag lenkt die Saite als Dreieck aus. Eine Periode der Steigung wird in die Schleife gespeist, geglättet über die Kontaktbreite. Ein Aufschlag lenkt die Saite in die Gegenrichtung aus, also mit umgekehrtem Vorzeichen, und trifft sie 15 % weiter vom Steg.

Im Tremolo folgen die Schläge im Abstand `1 / rate` aufeinander, je ±8 % unregelmäßig. Aufschläge haben 78 % der Kraft der Abschläge, jeder Schlag streut um ±12 %. Die neue Anregung kommt in die laufende Schwingung dazu. Vorher fängt der Finger die Saite ab: über anderthalb Perioden vor dem Schlag sinkt die Schleifenverstärkung auf bis zu die Hälfte, mit Kosinusform,

```
d(n) = 1 - 0,5 · sin²(π (n - n_s) / (1,5 P))
```

so wächst die Amplitude nicht mit jedem Schlag weiter an. Weil jeder Schlag die Phase der Saite neu setzt, ist das Tremolo kein reiner Ton, sondern hat leichte Rauigkeit, wie am Instrument.

Der Nagel klickt bei jedem Schlag: 2,5 ms bandpassgefiltertes Rauschen bei 3,8 bis 5,3 kHz direkt auf die Decke.

| Preset | Anschlagstelle vor dem Steg | Kontakt | Nagelklick | Wiederholung |
|---|---|---|---|---|
| `strike` | 5 cm | 1,5 mm | 0,35 | ein Schlag |
| `tremolo` | 6 cm | 1,8 mm | 0,25 | `rate` Schläge pro Sekunde |
| `pizzicato` | 14 cm, Fingerkuppe über dem Schallloch | 8 mm | 0 | ein Schlag |

## Korpus

Kleiner, flacher Korpus mit hoher Luftmode. Parallelbank aus Zwei-Pol-Resonatoren: Luftmode bei 275 Hz (Güte 8), Deckenmoden bei 430, 575, 740, 960, 1260 und 1600 Hz mit Güten von 12 bis 22, darüber ein fester, pseudozufälliger Satz schwächerer Moden bis 7,5 kHz. Ein Hochpass bei 150 Hz und ein Hochpass erster Ordnung bei 500 Hz für die Abstrahlung, dazu ein Tiefpass bei 9,5 kHz. Gegenüber der Gitarre fehlt der Bass fast ganz, der Klang ist hell und kurz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 64 bis 93 | 69 | Tonhöhe, auch gebrochen |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, so lange läuft auch das Tremolo |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,8 Cent), Anschlagstelle, Abklingzeit, Tremolo |
| `preset` | `strike`, `tremolo`, `pizzicato` | `strike` | Spielweise |
| `rate` | 5 bis 16 Hz | 11 | Schläge pro Sekunde im Tremolo |
| `string` | `'e'`, `'a'` | automatisch | Saite |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset oder eine unbekannte Saite ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über alle drei Presets, jeden zweiten Halbton von 64 bis 92, Velocity 0,2, 0,6 und 1, zwei Seeds, Tremolo mit 5, 11 und 16 Hz (810 Töne):

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `strike` −3,0, `tremolo` −3,7, `pizzicato` −3,0 dBFS |
| Tremolo über 4 s, jeder zweite Halbton, sechs Seeds | höchstens −3,2 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, jeder Halbton) | `strike` −5,7, `tremolo` −6,8, `pizzicato` −6,1 dBFS |
| Größter Sprung von Sample zu Sample | 0,26 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 8·10⁻⁵ |
| Stimmung `strike` und `pizzicato` (Spektralspitze 0,25 bis 1 s, jeder Halbton, drei Seeds) | höchstens 1,6 Cent |
| Rechenzeit für einen 1 s langen Ton | 0,02 s |
| Hörbeispiel `demos/balalaika.mjs` | −22,7 LUFS, Spitze −3,0 dBFS |

Im Tremolo setzt jeder Schlag die Phase neu, das Spektrum eines langen Fensters hat deshalb kein scharfes Maximum. Seine Spitze streut je nach Seed um bis zu 18 Cent, obwohl die Schleife genau so gestimmt ist wie bei `strike`.

## Grenzen

- Melodie und Begleitung auf mehreren Saiten zugleich, etwa ein Schlag über alle drei Saiten, gibt es nur durch mehrere Aufrufe.
- Die Saiten sind nicht über den Steg miteinander gekoppelt.
- Der Korpus ist nicht aus der Dreiecksform berechnet, die Moden sind gesetzt.

## Quellen

- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- M. Karjalainen, V. Välimäki, T. Tolonen: Plucked-string models: From the Karplus-Strong algorithm to digital waveguides and beyond. Computer Music Journal 22(3), 1998.
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
