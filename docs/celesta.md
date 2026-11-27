# Celesta

Eine Celesta über vier Oktaven, aus Biegeschwingungen einer Stahlplatte, einem Filzhammer mit
Hertz-Kontakt und einem hölzernen Resonanzkasten gerechnet. Kein Sample.

Datei: `instruments/celesta.mjs`. Mitbenutzt werden die Balkenmoden, der Hammerimpuls und die
Resonatoren aus `instruments/mallets/core.mjs` und `noiseBurst` aus
`instruments/harpsichord/board.mjs`. Demo: `node demos/celesta.mjs` schreibt `out/celesta.wav`.

## Schnittstelle

```js
import { render } from './instruments/celesta.mjs';
render({ midi: 84, velocity: 0.7, duration: 0.5, preset: 'standard', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 60 bis 108 (C4 bis C8), Standard 60 | Taste. Notiert wird die Celesta eine Oktave tiefer, `midi` ist die klingende Höhe |
| `velocity` | 0,01 bis 1, Standard 0,8 | Geschwindigkeit des Hammers |
| `duration` | 0,02 bis 20 s, Standard 1 | Haltedauer, danach legt sich der Dämpfer an. Bei `pedal` ohne Wirkung |
| `preset` | `standard`, `pedal`, `soft`, `hard` | Hammer und Pedal |
| `seed` | beliebige Zahl | Streuung der Anschlagstelle, der oberen Moden und der Geräusche |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird gerundet. NaN, unendliche
Werte, Text statt einer Zahl und unbekannte Presets werfen einen Fehler mit klarer Meldung. Gleicher
Seed, gleiche Samples.

## Platte

Jede Taste hat eine rechteckige Stahlplatte, die an ihren Knotenlinien aufliegt und frei schwingt.
Für den frei-freien Balken nach Euler-Bernoulli liegen die Biegemoden bei

```
f_n = f₁ · (β_n / β₁)²,   β_n L = 4,730; 7,853; 11,00; 14,14; 17,28
f_n / f₁ = 1; 2,756; 5,404; 8,933; 13,34
```

Der Grundton liegt genau auf der Stimmung (A = 440 Hz, gleichstufig), die oberen Moden streuen um
±0,5 %. Moden über 19 kHz entfallen, in der obersten Oktave bleiben nur zwei. Die Amplitude jeder
Mode ist die Modenform an der Anschlagstelle x = 0,43 bis 0,46 der Plattenlänge, mal einem Gewicht
(1; 0,55; 0,6; 0,35; 0,2) und einer Abstrahlung, die mit √(f_n / f₁) wächst und über 9 kHz abfällt.
Weil der Hammer knapp neben der Mitte trifft, klingen die geraden Moden schwach.

T60 des Grundtons: 5,5 s bei C4, 4,2 s bei C5, 3 s bei C6, 1,8 s bei C7, 1 s bei C8. Die oberen
Moden haben eine Güte Q = 2200 · (f / 2 kHz)^−0,3, also τ = Q / (π f), und sind nach wenigen
Zehntelsekunden weg. Das gibt den hellen Anschlag und den fast reinen Nachklang.

## Hammer

Ein Filzhammer drückt nach dem Hertz-Gesetz F = K δ^p auf die Platte. Der Kraftverlauf wird einmal
für den Exponenten p integriert und dann auf die Kontaktzeit skaliert. Die Kontaktzeit hängt von der
Aufprallgeschwindigkeit v = 0,12 + 0,88 · velocity ab, wie T ∝ v^((1 − p)/(1 + p)), und ist im
Diskant kürzer, weil dort die Hämmer kleiner sind: T₀ · (261,6 Hz / f₁)^0,45. Je länger der Kontakt,
desto stärker filtert er die oberen Moden weg. Der Pegelverlust, den der Filz beim Grundton macht,
wird über die Fourier-Transformierte des Kraftimpulses bei f₁ ausgeglichen, damit das Register
gleichmäßig bleibt.

## Resonanzkasten

Unter jeder Platte steht ein Holzkasten, auf ihren Grundton gestimmt. Er ist ein Resonator zweiter
Ordnung bei f₁ mit Q = 28 und Verstärkung 1,1 an der Spitze, der parallel zum direkten Klang der
Platte liegt. Er verstärkt den Grundton und lässt ihn etwas aufblühen. Weil er genau auf f₁ steht,
verschiebt er die Tonhöhe nicht.

Dazu kommen zwei Geräusche: die Taste auf dem Tastenbett (8 ms Rauschen, 70 bis 900 Hz) und der
Dämpferfilz beim Loslassen (12 ms, 200 Hz bis 2,2 kHz).

## Presets

| Preset | Hammer | Dämpfer |
| --- | --- | --- |
| `standard` | T₀ = 0,75 ms, p = 2,6 | legt sich beim Loslassen an: τ = 45 ms (C4) bis 25 ms (C8) |
| `pedal` | wie `standard` | Pedal getreten, die Platte klingt frei aus, bis zu 14 s |
| `soft` | T₀ = 1,25 ms, p = 3,0 | wie `standard`, runder und leiser |
| `hard` | T₀ = 0,4 ms, p = 2,2 | wie `standard`, glockiger, mehr obere Moden |

## Messwerte

Tonhöhe des Grundtons: auf 0,01 Cent genau über den ganzen Umfang, weil die erste Mode exakt auf
der Stimmung liegt und der Kasten genau auf sie gestimmt ist.

Prüfung über jede Taste, velocity 0,3 und 1, je drei Seeds: lautester Fall −4,7 dBFS (`standard`,
`pedal`), −6,3 dBFS (`soft`), −2,7 dBFS (`hard`). Bei velocity 1 liegen alle Tasten zwischen −2,7 und
−8,2 dBFS. Kein ungültiger Wert, Gleichanteil unter 10⁻¹⁰ der Spitze (Hochpass 20 Hz). Der größte
Sprung von Sample zu Sample ist 0,54 der Spitze bei C8: Das ist die Steigung eines Sinus bei
4,2 kHz, kein Knacken. Jede Note beginnt bei null und endet mit einer 40 ms langen Blende.

Rechenzeit: eine 1-Sekunden-Note unter 60 ms, mit Pedal und vollem Ausklang ebenso.

## Grenzen

* Torsionsmoden der Platte fehlen.
* Der Kasten ist ein einzelner Resonator, die Kopplung zurück auf die Platte fehlt. Eine echte
  Platte klingt durch den Kasten etwas kürzer.
* Kein Mitschwingen benachbarter Platten bei getretenem Pedal, mono, kein Raum.

## Quellen

* N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. Springer 1998, Kapitel 2
  (Balkenschwingungen) und 19 (Stabspiele).
* A. Chaigne, V. Doutaut: Numerical simulations of xylophones. I. Time-domain modeling of the
  vibrating bars. J. Acoust. Soc. Am. 101 (1997), für den Hertz-Kontakt des Schlägels.
