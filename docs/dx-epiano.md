# 6-Op FM E-Piano

Das glockige FM-E-Piano der Achtziger, im Stil des Yamaha DX7. Sechs Sinusoperatoren arbeiten als
drei Paare aus Träger und Modulator: ein hoher Modulator für den glasigen Anschlag, ein Paar für den
warmen Körper und ein Paar mit Rückkopplung für den Schimmer. Dahinter liegen ein Tiefpass, ein
Stereo-Chorus und ein leichtes Autopan. Kein Sample.

Datei: `instruments/dx-epiano.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/dx-epiano.mjs';
// meta.range: [36, 96], meta.presets: ['tine', 'bell', 'chorus']
const [left, right] = render({ midi: 64, velocity: 0.8, duration: 1.0, preset: 'tine', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 96 (C2 bis C7) | 64 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Anschlag: Pegel, Modulationsindex, Helligkeit des Tiefpasses |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `tine`, `bell`, `chorus` | `tine` | Klangfarbe |
| `seed` | Zahl | 1 | Startphasen von Chorus und Autopan |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein
unbekannter Name bei `preset` spielt `tine`, ein `preset`, das kein Text ist, wirft einen TypeError.
`midi` wird nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release-Zeit + 0,06 s lang.

## Operatoren

Die drei Paare, jeweils Modulator in die Phase des Trägers:

| Paar | Träger | Modulator | Index | Rolle |
| --- | --- | --- | --- | --- |
| A | Op 1 auf f₀ | Op 2 auf 14 · f₀ | I_tine · m · n · e_tine | glasiger Anschlag |
| B | Op 3 auf 0,9992 · f₀ | Op 4 auf f₀ | I_body · m · (0,28 + 0,72 · e_body) | warmer Körper |
| C | Op 5 auf d · f₀ | Op 6 auf r · f₀, mit Rückkopplung | I_shim · m · (0,35 + 0,65 · e_body) | Schimmer |

```
m = 0,18 + 1,35 · velocity^1,65          (Anschlag öffnet den Index)
n = (0,42 · SR − 14 · f₀) / (0,18 · SR)  (begrenzt auf 0,12 bis 1, gegen Spiegelungen im Diskant)
Op 6 = sin(φ₆ + fb · y),  y = (y + Op 6) / 2
Summe = 0,36 · Op 1 + 0,44 · Op 3 + 0,32 · Op 5
```

e_tine und e_body sind exponentielle Abfälle mit den Zeitkonstanten aus der Presettabelle, alle
mit der Tastenskalierung (261,63 Hz / f₀)^0,35: tiefe Töne klingen länger. Begrenzt wird auf 0,05
bis 0,6 s (Anschlag), 0,25 bis 2,2 s (Körper) und 0,45 bis 3,8 s (Träger).

## Hüllkurve, Filter, Chorus

Der Pegel steigt mit einer Zeitkonstante von 1,8 ms an, fällt dann exponentiell mit der
Trägerzeit und nach `duration` zusätzlich mit 0,32 · Release. Die Summe wird mit
0,04 + 0,96 · velocity^1,65 skaliert und läuft durch einen einpoligen Tiefpass bei
2,8 kHz + 8,5 kHz · velocity (1,8 bis 12 kHz).

Der Chorus liest dieselbe Verzögerungsleitung zweimal: links um 5,8 ms, rechts um 7,9 ms, beide
um ± die Chorustiefe moduliert, rechts mit dem 1,29-fachen Tempo. Das trockene Signal sinkt um
0,35 · Mix. Ein Autopan mit 2,4 Hz hebt eine Seite um 8 % und senkt die andere. Am Ende 1 ms
Einblendung, 10 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | I_tine | Anschlag | I_body | Körper | Op 6 (r, I_shim) | Op 5 (d) | fb | Träger | Release | Chorus Mix, Tempo, Tiefe |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `tine` | 2,35 | 0,14 s | 1,45 | 0,85 s | 1, 0,95 | 1,0022 | 0,14 | 1,65 s | 0,35 s | 0,34, 0,9 Hz, 2,4 ms |
| `bell` | 3,4 | 0,32 s | 1,15 | 0,65 s | 7, 1,55 | 1,003 | 0,18 | 2,1 s | 0,45 s | 0,40, 1,15 Hz, 2,8 ms |
| `chorus` | 2,1 | 0,18 s | 1,65 | 1,05 s | 2, 1,15 | 1,0035 | 0,16 | 1,85 s | 0,42 s | 0,62, 1,35 Hz, 3,6 ms |

`bell` hat einen stärkeren, länger klingenden Anschlag und den Schimmer-Modulator auf der
siebten Harmonischen. `chorus` hat den wärmsten Körper und den stärksten Chorus.

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `tine` | −1,7 dBFS | −4,2 dBFS | −16,4 dBFS |
| `bell` | −2,4 dBFS | −4,6 dBFS | −16,7 dBFS |
| `chorus` | −1,4 dBFS | −3,5 dBFS | −15,5 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0. Der Mittelwert des Signals liegt bei 7 bis
9 % der Spitze (siehe Grenzen). Größter Sprung von Sample zu Sample beim 0,75- bis 1,1-Fachen der
Spitze. 40 bis 60 ms vor dem Pufferende liegt der Pegel 32 bis 48 dB unter der Spitze.

Tonhöhe bei `tine` (velocity 0,8, Fenster 0,3 bis 0,8 s, Summe beider Kanäle): höchstens 5 Cent
daneben.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 35 ms.

## Grenzen

* Paar B (Träger 0,9992 · f₀, Modulator f₀) und bei `tine` auch Paar C (Träger 1,0022 · f₀,
  Modulator f₀) erzeugen eine Komponente bei der Differenzfrequenz, also weit unter 1 Hz. Ein
  Hochpass dagegen fehlt. Der Mittelwert der Ausgabe liegt deshalb bei 7 bis 9 % der Spitze.
* Die Hüllkurven sind einfache exponentielle Abfälle, keine Hüllkurven mit vier Raten und Pegeln
  wie beim Vorbild. Keine Pegelskalierung über die Tastatur außer der Dämpfung des hohen
  Modulators.
* Die Rückkopplung von Op 6 ist geglättet (Mittel aus altem und neuem Wert) und schwach (0,14 bis
  0,18), sie färbt kaum.
* Eine Stimme pro Aufruf, keine Dämpfermechanik und kein Pedal.

## Quellen

Im Code sind keine Quellen angegeben.
