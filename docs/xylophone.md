# Xylophon

`instruments/xylophone.mjs` erzeugt ein Konzertxylophon: Palisanderstäbe über kurzen Resonanzrohren,
angeschlagen mit harten Schlägeln. Gerechnet wird per Modalsynthese mit denselben Bausteinen wie die
Marimba (`instruments/mallets/core.mjs`): Balken-Eigenformen, Hertz-Kontakt, Zwei-Pol-Resonatoren.
Keine Samples. Demo: `node demos/xylophone.mjs` schreibt `out/xylophone.wav`.

```js
import { render } from './instruments/xylophone.mjs';
const x = render({ midi: 84, velocity: 0.9 });                     // Float64Array, mono, 48 kHz
const y = render({ midi: 72, preset: 'yarn', position: 0.5, seed: 3 });
```

## Schnittstelle

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 60 bis 108, Standard 72 | klingende Tonhöhe (das Xylophon klingt eine Oktave höher als notiert) |
| `velocity` | 0,02 bis 1 | Aufprallgeschwindigkeit des Schlägels |
| `preset` | `hard`, `rubber`, `yarn` | Schlägel: Kunststoff (Standard), Gummi, Garn |
| `hardness` | 0 bis 1, Standard 0,5 | verschiebt die Härte innerhalb der Schlägelart |
| `position` | 0,02 bis 0,5, Standard 0,38 | Anschlagstelle als Anteil der Stablänge, 0,5 ist die Mitte |
| `seed` | beliebige Zahl | kleine Streuung von Stimmung, Obertönen und Anschlagstelle |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, fehlende nehmen den Standard. NaN,
unendliche Werte und Text statt einer Zahl werfen einen Fehler mit dem Namen des Parameters, ebenso
ein unbekanntes Preset. Gleiche Argumente ergeben dasselbe Signal. Eine Notenlänge gibt es nicht,
der Stab klingt frei aus.

## Stab und Stimmung

Ein gleichmäßiger Balken mit freien Enden hätte nach Euler-Bernoulli die Verhältnisse
1 : 2,76 : 5,40 : 8,93. Beim Xylophon wird die Unterseite in der Mitte ausgesägt, bis die zweite
Mode genau auf der Duodezime liegt, also beim Dreifachen des Grundtons. Bei der Marimba liegt sie
dagegen auf der Doppeloktave (Verhältnis 4). Das ist der hörbare Unterschied: Der erste Oberton des
Xylophons ist eine Quinte über der Oktave und gibt dem Ton seine harte, hölzerne Helligkeit.

| Mode | bis C7 (MIDI 96) | C8 (MIDI 108) |
| --- | --- | --- |
| 1 | 1 | 1 |
| 2 | 3,0 | 2,88 |
| 3 | 6,15 | 5,7 |
| 4 | 9,9 | 8,9 |
| 5 | 14,4 | 12,8 |

Über C7 sind die Stäbe zu kurz für einen tiefen Unterschnitt, die Duodezime rutscht etwas nach
unten. Dazwischen wird linear übergeblendet. Zwei schwache Torsionsmoden bei etwa 2,3 und 4,6 kommen
dazu, angeregt, weil der Schlägel die Mittellinie des Stabs nie genau trifft.

Die Amplitude jeder Mode ist die Eigenform am Anschlagort,

```
φn(x) = cosh βn x + cos βn x − σn (sinh βn x + sin βn x),   βn L = 4,730; 7,853; 10,996; ...
```

gewichtet mit 1 : 1,25 : 0,8 : 0,45 : 0,25. In der Stabmitte (`position: 0.5`) liegt ein Knoten der
zweiten Mode, die Duodezime fällt weg und der Ton wird hohl. Nahe am Ende schwingen alle Moden
gleichphasig; der Pegel wird dort wie bei der Marimba über `strikeGain` auf den Wert in der Stabmitte
begrenzt.

## Dämpfung

Der Grundton klingt mit T60 = 1,5 s bei C4, 1,05 s bei C5, 0,62 s bei C6, 0,36 s bei C7 und 0,2 s
bei C8 (logarithmisch interpoliert). Das ist deutlich kürzer als bei der Marimba, denn die Stäbe sind
dicker und schmaler. Die höheren Moden haben die Güte

```
Q = 180 · (f / 1 kHz)^−0,2,   τ = Q / (π f)
```

und sind nach wenigen Zehntelsekunden verklungen. Über 7 kHz senkt ein sanfter Abfall zweiter
Ordnung die Amplituden (Abstrahlung kleiner Flächen), Moden über 0,45 · 48 kHz entfallen.

## Resonanzrohr

Unter jedem Stab hängt ein unten geschlossenes Rohr. Ein solches Rohr hat Resonanzen nur bei den
ungeraden Vielfachen seiner Viertelwelle, also bei f und 3f. Weil die zweite Mode des Stabs auf 3f
gestimmt ist, verstärkt dasselbe Rohr Grundton und Duodezime. Modelliert sind zwei Bandpässe:

- bei 1,002 · f, Güte 24, angetrieben vom Grundton des Stabs, Anteil 0,9
- bei 3,006 · f, Güte 40, angetrieben von der zweiten Mode, Anteil 0,35

Die Rohre sind kurz (eine Viertelwelle von C5 misst 16 cm) und ihre Güte ist klein, deshalb tragen
sie den Ton nicht so lange wie bei der Marimba.

## Schlägel

Der Kontakt folgt dem Hertz-Gesetz `F = K·δ^p`. Die Form des Kraftpulses wird einmal in normierter
Zeit integriert, die Kontaktdauer skaliert mit `T ∝ v^((1−p)/(1+p))` und mit `(523 Hz / f)^0,2`,
weil kurze Stäbe steifer sind.

| Preset | Kontakt bei voller Geschwindigkeit (C5) | Exponent `p` | Klick |
| --- | --- | --- | --- |
| `hard` | 0,2 ms | 1,5 | deutlich |
| `rubber` | 0,42 ms | 1,8 | mittel |
| `yarn` | 0,85 ms | 2,3 | leise |

`hardness` verschiebt die Kontaktdauer um den Faktor 1,4 (weich) bis 0,7 (hart) und `p` um ±0,2.
Ein kräftiger Anschlag macht den Kontakt zusätzlich etwas härter. Ein kurzer, vom Kontakt
bandbegrenzter Rauschimpuls bildet das Klacken des Kunststoffkopfs auf dem Holz nach.

## Messung

- Tonhöhe: Spitze des Grundtons im 262144-Punkte-Spektrum mit Parabel-Interpolation. Über alle drei
  Schlägel, MIDI 60 bis 108 und velocity 0,2 bis 1 liegt die Abweichung unter 1 Cent; die Streuung
  pro Seed beträgt ±1 Cent.
- Pegel: Bei velocity 1 liegt die lauteste Note über alle Presets bei −2,9 dBFS. Hohe Töne sind etwas
  leiser, ein Faktor `(f / 262 Hz)^0,12` gleicht das teilweise aus.
- Jeder Ton beginnt und endet bei null (30 ms Kosinus-Blende am Ende). Eine Note rendert in wenigen
  Millisekunden.

## Bekannte Schwächen

- Die Eigenformen stammen vom gleichmäßigen Balken, der Unterschnitt verschiebt die Knoten in
  Wirklichkeit etwas.
- Das Rohr hört den Stab, aber nicht umgekehrt. Seine Rückwirkung auf die Dämpfung steckt in der
  Nachklingzeit des Grundtons.
- Kein Raum, keine Stereoabbildung.
