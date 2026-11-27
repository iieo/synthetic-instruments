# Spielzeugklavier

Ein Kinderklavier über drei Oktaven: Kleine Hämmer schlagen einseitig eingespannte Metallstäbe an,
der dünne Kasten strahlt den Klang ab. Kein Sample.

Datei: `instruments/toy-piano.mjs`. Mitbenutzt werden die Balkenmoden, der Hammerimpuls und
`addMode` aus `instruments/mallets/core.mjs`, der Modalkorpus `makeBody` aus
`instruments/strings-bowed/body.mjs` und `noiseBurst` aus `instruments/harpsichord/board.mjs`.
Demo: `node demos/toy-piano.mjs` schreibt `out/toy-piano.wav`.

## Schnittstelle

```js
import { render } from './instruments/toy-piano.mjs';
render({ midi: 79, velocity: 0.7, preset: 'upright', tuning: 'exact', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 60 bis 96 (C4 bis C7), Standard 72 | Taste |
| `velocity` | 0,01 bis 1, Standard 0,8 | Geschwindigkeit des Hammers |
| `preset` | `upright`, `grand`, `plastic` | Bauform und Kasten |
| `tuning` | `exact`, `toy` | Stäbe genau gestimmt oder verstimmt wie ein echtes Spielzeug |
| `seed` | beliebige Zahl | Anschlagstelle, Streuung der oberen Moden, Geräusche |

Ein Spielzeugklavier hat keine Dämpfer, der Stab klingt aus, bis er still ist. Es gibt deshalb keine
Haltedauer. Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird gerundet. NaN,
unendliche Werte, Text statt einer Zahl, unbekannte Presets und ein `tuning` außer `exact` und `toy`
werfen einen Fehler. Gleicher Seed, gleiche Samples.

## Stab

Jeder Ton ist ein runder Metallstab, an einem Ende in eine Schiene geschraubt, am anderen frei. Für
den eingespannten Balken nach Euler-Bernoulli liegen die Biegemoden bei

```
f_n / f₁ = (β_n / β₁)²,   β_n L = 1,875; 4,694; 7,855; 10,996
f_n / f₁ = 1; 6,267; 17,55; 34,39
```

Die Obertöne liegen also weit und unharmonisch über dem Grundton, das macht den gläsernen,
leicht blechernen Klang. Moden über 18 kHz entfallen. Die oberen Moden streuen um ±1,2 %.
Angeschlagen wird bei 0,82 bis 0,88 der Länge, nahe am freien Ende, wo jede Mode fast im Bauch
liegt. Amplitude: Modenform dort mal Gewicht (1; 0,8; 0,45; 0,25), über 9 kHz abfallend.

Ein Stab ist nie ganz rund. Jede Mode hat deshalb eine schwächere Zwillingsmode in der zweiten
Biegeebene, beim Grundton 1 bis 3,5 Cent höher, bei den oberen Moden 4 bis 14 Cent, mit 15 bis 35 %
der Amplitude. Das gibt das leise Schweben im Ausklang.

T60 des Grundtons beim `upright`: 2,4 s bei C4, 1,9 s bei C5, 1,4 s bei C6, 0,9 s bei C7. Obere
Moden mit Q = 1400 · (f / 2 kHz)^−0,3.

## Hammer und Mechanik

Der Hammer aus Hartplastik oder Holz trifft nach dem Hertz-Gesetz mit p = 1,5 und einer
Kontaktzeit von etwa 0,28 ms, die mit der Aufprallgeschwindigkeit v = 0,12 + 0,88 · velocity wie
v^−0,2 kürzer wird. Dazu kommen das Klicken des Kontakts selbst und die Plastiktaste, die auf ihren
Anschlag schlägt (4 ms Rauschen, 300 Hz bis 3,5 kHz).

Klappern: Ein Stab, der locker in der Schiene sitzt, schlägt bei großem Ausschlag gegen die
Halterung. Überschreitet der Grundton einen Spielraum (die halbe Spitze, bei leisem Anschlag etwas
weniger), kommt auf jeder Spitze ein Rauschstoß dazu, proportional zum Überschuss. Er hört von
selbst auf, sobald der Stab ruhiger schwingt.

## Kasten

Die Stäbe geben ihre Energie über die Schiene an den Kasten ab, der eigentlich klingt. Er ist eine
Bank aus Resonatoren zweiter Ordnung mit ein paar tiefen Moden und einem dichten Feld darüber.

| Preset | Kasten | Ausklang | Klappern |
| --- | --- | --- | --- |
| `upright` | Holzkasten, Moden 185, 335, 540, 820, 1240 Hz, dichtes Feld bis 9 kHz | × 1 | wenig |
| `grand` | kleiner Flügel, größer, Moden ab 128 Hz | × 1,4 | kaum |
| `plastic` | Plastikgehäuse, Moden 430 bis 2150 Hz mit niedriger Güte, Tiefpass 7 kHz | × 0,55 | deutlich |

## Stimmung

Mit `tuning: 'exact'` liegt der Grundton auf der Stimmung (A = 440 Hz, gleichstufig). Mit `'toy'`
bekommt jeder Stab eine feste Abweichung von bis zu ±14 Cent. Sie gehört zur Taste, nicht zum Seed:
Dasselbe Spielzeug ist jedes Mal gleich verstimmt (C4 −4,5, C5 +5,2, C6 +13,3, C7 −5,0 Cent). Die
Funktion `toyCents(midi)` gibt den Wert zurück.

## Messwerte

Tonhöhe bei `exact`: höchstens 0,7 Cent daneben. Die Abweichung kommt von der Zwillingsmode, die
die gemessene Spitze ein wenig nach oben zieht. Bei `toy` trifft die Messung die eingestellte
Verstimmung auf 0,6 Cent.

Prüfung über jede dritte Taste, velocity 0,3 und 1, je drei Seeds: lautester Fall −4,1 dBFS
(`upright`), −3,4 dBFS (`grand`), −3,1 dBFS (`plastic`). Bei velocity 1 liegen alle Tasten zwischen
−3 und −10,5 dBFS, je nachdem, wie der Grundton zu den Moden des Kastens passt. Kein ungültiger Wert,
Gleichanteil unter 10⁻¹⁰ der Spitze (Hochpass 20 Hz), größter Sprung 0,28 der Spitze. Jede Note
beginnt bei null und endet mit einer 50 ms langen Blende, sobald der langsamste Stab um 60 dB
abgeklungen ist.

Rechenzeit: eine Note mit vollem Ausklang (bis 4 s) höchstens 125 ms.

## Grenzen

* Der Kasten ist ein Filter. Dass er die Stäbe zurück bremst und benachbarte Stäbe anregt, fehlt.
* Das Klappern ist ein Schwellenmodell, keine echte Kontaktmechanik.
* Mono, kein Raum.

## Quellen

* N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. Springer 1998, Kapitel 2
  (Balkenschwingungen) und 19.
* A. Chaigne, V. Doutaut: Numerical simulations of xylophones. I. J. Acoust. Soc. Am. 101 (1997),
  für den Hertz-Kontakt.
