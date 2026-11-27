# Harmonium

Ein Druckwindharmonium mit fünf Registerkombinationen und Tremulant. Jede Zunge ist ein
selbsterregter Schwinger, der den Luftstrom durch ihren Schlitz zerhackt. Kein Sample.

Datei: `instruments/harmonium.mjs`. Mitbenutzt werden `SVF` und `decimate` aus
`instruments/synth/dsp.mjs`, `biquad` aus `instruments/drums/dsp.mjs` und `noiseBurst` aus
`instruments/harpsichord/board.mjs`. Demo: `node demos/harmonium.mjs` schreibt `out/harmonium.wav`.

## Schnittstelle

```js
import { render } from './instruments/harmonium.mjs';
render({ midi: 60, velocity: 0.6, duration: 2, preset: 'celeste', tremolo: 'on', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 36 bis 96 (C2 bis C7), Standard 60 | Taste. Beim 16-Fuß klingt eine Zunge eine Oktave tiefer, beim 4-Fuß eine höher |
| `velocity` | 0,01 bis 1, Standard 0,8 | Winddruck aus den Tretbälgen (Expression). Lauter und etwas heller |
| `duration` | 0,02 bis 30 s, Standard 1 | Haltedauer |
| `preset` | `diapason`, `oboe`, `bourdon`, `celeste`, `full` | Gezogene Register |
| `tremolo` | `off`, `on` | Tremulant |
| `seed` | beliebige Zahl | Startphase der Zungen und Takt der Tretbälge |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird gerundet. NaN, unendliche
Werte, Text statt einer Zahl, ein unbekanntes Preset und ein `tremolo` außer `on` und `off` (oder
`true` und `false`) werfen einen Fehler. Gleicher Seed, gleiche Samples.

## Zunge und Schlitz

Eine Messingzunge sitzt in einem Schlitz, durch den sie hindurchschwingen kann. Solange ihre Spitze
im Schlitz steckt, ist er fast dicht. Erst wenn sie weiter als die Plattendicke herausschwingt, geht
die Öffnung auf. Gerechnet wird die Auslenkung x = A(t) · sin(2π f t) und daraus die Öffnungsfläche

```
S(x) = 0,02 + w(x − e) + b · w(−x − e)
w(y) = (y + √(y² + 0,07²)) / 2
```

e ist der Weg bis zum Rand des Schlitzes in Einheiten des vollen Ausschlags, b wie weit der Schlitz
auf der Rückseite öffnet. w ist eine gerundete Rampe, weil die Strömung an den Kanten nicht
schlagartig einsetzt. Der Volumenstrom folgt Bernoulli, U = S(x) · √p, und abgestrahlt wird seine
Änderung, dU/dt. Großes e gibt schmale Luftpulse und einen nasalen, obertonreichen Klang, kleines e
breite Pulse und einen runden.

Die Zunge ist ein selbsterregter Schwinger. Ihre Amplitude wächst nach dem Öffnen des Ventils wie
bei einem van-der-Pol-Oszillator logistisch an:

```
A(t) = A_max / √(1 + (1/a₀² − 1) · e^(−2σt)),   a₀ = 0,02,   σ = 8 √f · (0,6 + 0,4 p₀)
```

Das sind etwa 90 ms Ansprache im tiefen Bass und 15 ms bei 1 kHz. A_max = (0,9 + 0,5 p) · √(p / p₀)
folgt dem Druck. Die Zunge schwingt im Modell genau auf ihrer Stimmung (A = 440 Hz, gleichstufig).
Tiefe Zungen sind breiter und lassen mehr Luft durch: der Pegel einer Zunge wird mit
(261,6 Hz / f)^0,85 gewichtet.

Gerechnet wird mit vierfacher Abtastrate, danach senkt ein Kaiser-Tiefpass bei 20,5 kHz auf 48 kHz.
Der Anteil an Energie, der nicht auf Vielfachen des Grundtons liegt, ist bei C7 im Hautbois kleiner
als −46 dB: keine hörbaren Spiegelfrequenzen.

## Wind

Die Taste öffnet ein Ventil. Der Druck in der Kanzelle steigt mit τ = 6 ms an und fällt beim
Loslassen mit τ = 25 ms + 20 ms · (130 Hz / f)^0,4. Der Grunddruck ist p₀ = 0,15 + 0,85 · velocity.
Die Tretbälge lassen ihn mit 0,7 bis 1 Hz um ±1,5 % schwanken. Der Tremulant moduliert ihn mit
5,6 Hz um ±12 %. Ventil und Tastenbett geben je ein kurzes, dumpfes Geräusch.

## Register

Jede Zungenreihe hat ihre eigene Zungenform und Kanzelle. Die Kanzelle wird als Hochpass, Formant
(Bandpass, zum Signal addiert) und Tiefpass gerechnet.

| Reihe | Fußlage | e | b | Kanzelle |
| --- | --- | --- | --- | --- |
| Bourdon | 16' | 0,30 | 0,60 | Formant 420 Hz, Tiefpass 1,6 kHz |
| Diapason | 8' | 0,38 | 0,45 | Formant 950 Hz, Tiefpass 3,2 kHz |
| Voix céleste | 8', 6 Cent höher | 0,38 | 0,45 | Formant 1 kHz, Tiefpass 3 kHz |
| Hautbois | 8' | 0,68 | 0,12 | Hochpass 260 Hz, Formant 1,9 kHz (Q 3, stark) |
| Clairon | 4' | 0,50 | 0,30 | Formant 2,4 kHz, Tiefpass 5,2 kHz |

| Preset | Reihen |
| --- | --- |
| `diapason` | Diapason |
| `oboe` | Hautbois |
| `bourdon` | Bourdon und Diapason |
| `celeste` | Diapason und Voix céleste. Die zweite Reihe ist absichtlich 6 Cent höher gestimmt und schwebt mit dem Diapason |
| `full` | Bourdon, Diapason, Hautbois, Clairon |

Das Gehäuse gibt um 210 Hz etwas Wärme dazu (+2,5 dB), der Schwellkasten dämpft über 9 kHz.

## Messwerte

Tonhöhe des Grundtons über den ganzen Umfang auf 0,03 Cent genau. Bei `celeste` liegt die zweite
Reihe wie beschrieben 6 Cent darüber, die gemessene Spitze wandert dort mit der Schwebung.

Prüfung über jede zweite Taste, velocity 0,3 und 1, je drei Seeds:

| Preset | lautester Fall | leisester Fall bei velocity 1 |
| --- | --- | --- |
| `diapason` | −3,0 dBFS | −12,9 dBFS |
| `oboe` | −2,4 dBFS | −15,0 dBFS |
| `bourdon` | −2,8 dBFS | −15,7 dBFS |
| `celeste` | −3,0 dBFS | −12,9 dBFS |
| `full` | −3,0 dBFS | −18,8 dBFS |

Mit Tremulant steigt die Spitze um bis zu 1,4 dB. Kein ungültiger Wert, Gleichanteil unter 4·10⁻⁷
der Spitze. Jede Note beginnt bei null und endet mit einer 10 ms langen Blende nach dem Ausklang.

Rechenzeit: eine 1-Sekunden-Note höchstens 160 ms (`celeste` im Bass), wegen der vierfachen
Abtastrate.

## Grenzen

* Die Zunge schwingt rein sinusförmig mit fester Frequenz. Dass ihre Tonhöhe leicht vom Druck
  abhängt, fehlt.
* Die Kanzellen sind Filter, keine Luftvolumen, die auf die Zunge zurückwirken.
* Der leiseste Bass liegt bis 16 dB unter dem Diskant, die Formanten sitzen fest in Hz.
* Mono, kein Raum.

## Quellen

* J. Cottingham: Acoustics of free-reed instruments. Physics Today 64 (2011).
* L. Millot, C. Cuesta: Modelling and simulation of free reed instruments. Acta Acustica united with
  Acustica 93 (2007).
* N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. Springer 1998, Kapitel 13.
