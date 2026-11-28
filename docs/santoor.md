# Santoor

Ein persisch-indisches Hackbrett mit vierfach bespannten Saitenchören, angeschlagen mit leichten
Holzklöppeln (Mezrab). Jeder Ton wird aus vier leicht verstimmten Saitenschleifen (Karplus-Strong
mit Tiefpass in der Schleife), einem kurzen Klöppelimpuls und festen Resonanzen für den Kasten
gerechnet. Kein Sample.

Datei: `instruments/santoor.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/santoor.mjs';
// meta.range: [48, 91], meta.presets: ['struck', 'tremolo', 'soft']
const [left, right] = render({ midi: 69, velocity: 0.8, duration: 1.8, preset: 'struck', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 48 bis 91 (C3 bis G6) | 69 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Schlagstärke: Pegel, Kontaktzeit, Helligkeit |
| `duration` | 0,08 bis 20 s | 1,8 | Haltedauer. Danach wird der Chor leicht abgedämpft, beim `tremolo` endet hier der Wirbel |
| `preset` | `struck`, `tremolo`, `soft` | `struck` | Spielweise |
| `seed` | Zahl, wird abgerundet | 1 | Streuung von Anschlagstelle, Dämpfung, Rauschen und Wirbel |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Nicht endliche Zahlen, Text statt
einer Zahl und ein unbekanntes Preset fallen still auf den Standard zurück, ein Fehler wird nicht
geworfen. `midi` wird nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` plus Nachklang lang: beim `tremolo` 0,9 s, sonst
1,3 s · (440 Hz / f₀)^0,35, begrenzt auf 0,6 bis 2,0 s.

## Saitenchor

Vier Schleifen liegen symmetrisch um f₀, bei −1,4, −0,5, +0,5 und +1,4 Cent. Sie stehen im
Stereobild bei −0,45, −0,15, +0,15 und +0,45. Die äußeren beiden klingen mit 0,95 · T60 etwas
kürzer. Die Schwebungen der vier Saiten geben den schimmernden Nachklang.

Jede Schleife ist eine Verzögerungsleitung mit kubischer Interpolation, einpoligem Tiefpass,
Hochpass gegen Gleichanteil und fester Schleifenverstärkung:

```
g      = 0,46 − 0,43 · bright ± 0,01     (begrenzt auf 0,02 bis 0,52)
bright = (0,20 + 0,75 · velocity^1,15) · s,   s = 0,68 bei soft, sonst 1
T60    = 2,8 s · (440 Hz / f₀)^0,45      (begrenzt auf 0,75 bis 4 s)
Schleifenverstärkung = 10^(−3 / (T60 · f₀))
```

Die Länge der Leitung wird um die Phasenlaufzeit des Tiefpasses verkürzt, nicht um die des
Hochpasses. Nach Ende von `duration` sinkt die Schleifenverstärkung innerhalb von 180 ms um
0,35 % pro Umlauf.

## Klöppel

Die Kontaktzeit ist 1,2 ms (bei `soft` 3,6 ms) plus 2,6 ms · (1 − velocity). In dieser Zeit liefert
der Klöppel einen Puls sin^1,4 · (0,42 + 0,85 · Rauschen), gefiltert mit einem Tiefpass bei
950 Hz (bei `soft` 750 Hz) + 8,8 kHz · velocity^1,55 + 1,2 · f₀ (0,7 bis 14 kHz) und einem Hochpass
bei 120 Hz. Die Anschlagstelle liegt bei β = 0,16 ± 0,01 der Saitenlänge:

```
e(n) = a(n) − 0,72 · a(n − β · SR / f₀)
```

Die vier Saiten bekommen den Impuls abwechselnd mit 0,27 und 0,30. In den ersten 110 Samples
kommt ein Klopfgeräusch dazu, ein Bandpass bei 2,8 kHz + 1,6 kHz · velocity (bei `soft` 1,4 kHz und
leiser).

## Kasten und Ausgang

Fünf Resonanzen für den Walnusskasten, links 195, 410, 860, 1950 und 4100 Hz, rechts 205, 430, 900,
2040 und 4280 Hz, mit +2,2 bis +3,8 dB. Die oberste ist bei `soft` fast flach (+0,5 dB). Danach ein
Tiefpass bei 900 Hz (bei `soft` 750 Hz) + 7,8 kHz · velocity^1,65 + 0,9 · f₀ (0,7 bis 12,8 kHz,
rechts 3 % höher) und ein Hochpass bei 95 Hz. Drei frühe Reflexionen je Seite (9, 18, 29 ms links,
11, 22, 33 ms rechts).

Der Pegel ist 3,4 (bei `tremolo` 2,2) mal (440 Hz / f₀)^0,16, am Ende begrenzt eine weiche Kennlinie
alles über 0,84 auf höchstens 0,91. Einblendung 0,5 ms, Ausblendung 40 ms.

## Presets

| Preset | Spielweise |
| --- | --- |
| `struck` | ein Schlag mit dem Holzklöppel |
| `soft` | längere Kontaktzeit, dunklerer Impuls und dunklere Saite, leiseres Klopfen, kaum Höhenresonanz im Kasten |
| `tremolo` | Wirbel (Riz) mit 13 Hz + 1,8 Hz · velocity, die Hände wechseln sich ab (1 und 0,86), jeder Abstand zufällig zwischen 0,9 und 1,1 Perioden. Der erste Schlag mit 0,95, alle weiteren mit 0,62. Linke und rechte Hand verschieben das Stereobild leicht |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `struck` | −0,8 dBFS | −2,1 dBFS | −10,0 dBFS |
| `tremolo` | −0,8 dBFS | −2,9 dBFS | −12,0 dBFS |
| `soft` | −0,8 dBFS | −0,8 dBFS | −11,6 dBFS |

−0,8 dBFS ist die Obergrenze der Ausgangskennlinie. Kein ungültiger Wert, erstes und letztes
Sample exakt 0, Gleichanteil höchstens 2·10⁻³ der Spitze. Der größte Sprung von Sample zu Sample
liegt beim 0,85- bis 2-Fachen der Spitze (breitbandiger Anschlag).

Tonhöhe (velocity 0,8, Fenster 0,3 bis 0,8 s, Summe beider Kanäle): C3 klingt 24 Cent zu hoch, C4
12 Cent, C5 6 Cent, darüber 2 bis 7 Cent.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 45 ms.

## Grenzen

* Die vier Saiten schwingen unabhängig, ihre Kopplung über den Steg fehlt. Andere Chöre schwingen
  nicht mit.
* Im Bass klingt der Chor zu hoch (siehe Messwerte). Der Hochpass in der Schleife wird bei der
  Länge der Leitung nicht berücksichtigt.
* Das Abdämpfen nach `duration` wirkt pro Umlauf und ist im Bass schwach.
* Bei velocity 1 läuft fast jeder Ton in die Ausgangsbegrenzung.
* Ein erneuter Schlag beim Wirbel dämpft die Saiten nicht kurz ab. Der Kasten ist ein fester Satz
  Glockenfilter.

## Quellen

Im Code sind keine Quellen angegeben.
