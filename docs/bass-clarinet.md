# Bassklarinette

`instruments/bass-clarinet.mjs` ist eine Bassklarinette, eine tief gestimmte zylindrische
Rohrblattklarinette mit nach oben gebogenem Metallbecher. Ungerade und gerade Teiltöne werden
getrennt erzeugt und je durch eine eigene Kennlinie geschickt. Im tiefen Register überwiegen die
ungeraden, nach oben kommen die geraden dazu. Formanten, ein mitlaufender Tiefpass, Luftgeräusch,
auf Wunsch ein Slap und frühe Reflexionen formen den Klang. Kein Sample.

Datei: `instruments/bass-clarinet.mjs`, mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Eine eigene Demo gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/bass-clarinet.mjs';
// meta.presets: ['chalumeau', 'legato', 'slap'], meta.range: [34, 72]
render({ midi: 53, velocity: 0.8, duration: 1.5, preset: 'chalumeau', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 34 bis 72 (B♭1 bis C5), Standard 53 | Tonhöhe |
| `velocity` | 0,05 bis 1, Standard 0,8 | Blasstärke: Pegel, Helligkeit, Antrieb der Kennlinie |
| `duration` | ab 0,05 s, ohne Obergrenze, Standard 1,5 | Haltedauer |
| `preset` | `chalumeau`, `legato`, `slap`, Standard `chalumeau` | Ansprache, Helligkeit, Slap, Vibrato |
| `seed` | ganze Zahl, Standard 1 | Vibratorate, Atemschwankung, Zufallswege, Rauschen |

`midi` und `velocity` werden auf die Grenzen gesetzt, `midi` wird nicht gerundet. Eine Prüfung auf
gültige Zahlen gibt es nicht: NaN läuft durch und ergibt eine unbrauchbare Ausgabe. Ein unbekanntes
Preset wird durch `chalumeau` ersetzt. Der Zufallsgenerator wird aus `seed | 0` und `midi` gebildet,
ein Bruchteil im Seed wird also abgeschnitten, und das Preset geht nicht ein.

Der Puffer ist `duration` + 85 ms Ausklang + 0,16 s lang.

## Register

Zwei Übergänge steuern die Klangfarbe nach Lage:

```
throat  = (midi − 52) / 10,  begrenzt auf 0 bis 1   (Kehltöne)
clarion = (midi − 60) / 8,   begrenzt auf 0 bis 1   (Klarinregister)
evenMix = 0,08 + 0,34 · throat + 0,28 · clarion
```

Bis E3 sind die geraden Teiltöne also fast stumm, ab G♯4 tragen sie mit 0,70 bei.

## Rohrblatt

Mit `vBr = velocity^1,75` und höchstens `min(15, ⌊0,42 · SR / f₀⌋)` Teiltönen:

```
a_2    = (0,14 + 0,86 · vBr) · (0,42 + 0,58 · bloom)
a_h+1  = a_h · (0,58 + 0,25 · velocity − 0,1 · throat)
x_u    = 1,15 · sin φ + Σ ungerade h≥3  a_h · sin(h φ)
x_g    = Σ gerade h  0,72 · a_h · sin(h φ)
y      = tanh(0,5 · drive · x_u) + evenMix · tanh(0,48 · drive · x_g)
drive  = (driveBase + driveSpan · vBr) · (0,42 + 0,58 · bloom) · (1 + 0,1 · Vibrato + 0,08 · w_B + Atem)
```

Die symmetrische `tanh`-Kennlinie auf den ungeraden Teiltönen erzeugt wieder nur ungerade, wie bei
einer zylindrischen Bohrung. `bloom` steigt mit Smoothstep über `bloomSec · (1,15 − 0,25 ·
velocity)`. `w_B` ist ein langsamer Zufallsweg (1,2 Hz), „Atem“ ein Sinus mit 1,5 bis 2,0 Hz und
4,5 % Tiefe, der über 0,15 s einsetzt.

## Tonhöhe

In Cent: ein Unterschwung beim Ansatz, bei `slap` `−35 · e^(−t / 12 ms)`, sonst
`−5 · e^(−t / 14 ms)`. Dazu das Vibrato mit 4,43 bis 4,78 Hz und der Tiefe des Presets, das nach
`min(0,3 s, 0,26 · duration)` über 0,35 s einsetzt und beim Loslassen endet, und `1,5 · w_P` aus
einem zweiten Zufallsweg (1,4 Hz).

## Hüllkurve, Luft und Slap

Anstieg mit Smoothstep über `atkSec · (1,15 − 0,25 · velocity)`, nach `duration` 85 ms
Kosinusflanke. Das Signal wird zusätzlich mit `0,3 + 0,7 · bloom` gewichtet.

Luft: Rauschen durch einen Hochpass bei 500 Hz und einen Tiefpass bei 2,8 kHz (beide einpolig),
Pegel `airAmt · (0,5 + 0,5 · velocity) + 0,16 · e^(−t / 20 ms)`.

Slap, nur bei `slap` und in den ersten 60 ms: ein Sinus, dessen Frequenz von 2,6 f₀ mit
`e^(−t / 8 ms)` auf 1,2 f₀ fällt, mit 0,45 Teilen Rauschen gemischt, durch eine starke Anhebung bei
420 Hz (Q 2,2, +8 dB) und einen Tiefpass bei 1,6 kHz. Pegel `e^(−t / 11 ms) · (0,4 + 0,6 · velocity)
· 0,9`. Der Slap wird nach der Hüllkurve addiert, er klingt also schon vor dem eigentlichen Ton.

## Filter

Nacheinander: Becherresonanz bei 315 Hz (Q 1,2, +3,4 dB), Holzkorpus bei 860 Hz (Q 1,3,
+2,4 dB − 1,2 dB · throat), Rohrblattkante bei 2100 Hz (Q 1,5, +1,8 dB), Hochpass 32 Hz, der
Tiefpass des Bechers (Q 0,6) und ein einpoliger Tiefpass bei 3,6 kHz. Der Becher-Tiefpass folgt alle
32 Samples der Formel

```
f_c = f₀ · (fcLo + (fcHi − fcLo) · vBr · (1 − 0,18 · throat) · (0,4 + 0,6 · bloom))
      · (1 + 0,12 · Vibrato + 0,08 · w_B)
```

begrenzt auf 175 bis 6800 Hz. Danach wird der Pegel mit `1 + 0,08 · Vibrato + 0,06 · w_B + Atem`
moduliert. Gesamtpegel: `(0,04 + 0,96 · velocity^0,8) · gain · (175 Hz / f₀)^0,18`.

Frühe Reflexionen bei 10, 19, 30 und 41 ms (Gewichte 0,48, −0,36, 0,28 und −0,2) durch einen
einpoligen Tiefpass bei 2,1 kHz, Anteil 0,16. Eine weiche Begrenzung setzt über 0,82 ein und hält
unter 0,92. Die ersten 28 Samples und die letzten 14 ms werden linear ein- und ausgeblendet.

## Presets

| Preset | `atkSec` | `bloomSec` | `fcLo` bis `fcHi` (mal f₀) | Antrieb | Luft | Slap | Vibrato | `gain` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `chalumeau` | 28 ms | 110 ms | 1,15 bis 6,2 | 0,8 + 2,55 vBr | 0,022 | aus | 6,5 Cent | 0,135 |
| `legato` | 52 ms | 160 ms | 1,05 bis 5,0 | 0,72 + 2,2 vBr | 0,028 | aus | 7,5 Cent | 0,145 |
| `slap` | 12 ms | 75 ms | 1,25 bis 6,8 | 0,9 + 2,75 vBr | 0,024 | 1,0 | 5,5 Cent | 0,135 |

## Grenzen

* `legato` ist nur ein weicherer, langsamerer Ansatz. Gebunden wird nicht, jede Note setzt neu an.
* Kein Modell von Rohrblatt und Bohrung. Klappen, Überblasen und Registerwechsel innerhalb einer
  Note fehlen, das Register ergibt sich nur aus `midi`.
* Eingaben werden außer `midi` und `velocity` nicht begrenzt. Ein sehr großes `duration` erzeugt
  einen entsprechend großen Puffer.
* Mono, kein Raum außer den vier frühen Reflexionen.
