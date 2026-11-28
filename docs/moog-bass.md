# Analog Ladder Bass

Ein monophoner Analogbass im Stil des Minimoog. Drei Oszillatoren mit leichter Drift laufen durch
ein vierpoliges Kaskadenfilter mit tanh-Sättigung in jeder Stufe und Rückkopplung für die
Resonanz, doppelt überabgetastet. Eine schnelle Filterhüllkurve gibt den Anschlag. Kein Sample.

Datei: `instruments/moog-bass.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/moog-bass.mjs';
// meta.range: [24, 67], meta.presets: ['fat', 'punchy', 'acid']
const [left, right] = render({ midi: 40, velocity: 0.8, duration: 0.5, preset: 'fat', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 24 bis 67 (C1 bis G4) | 40 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Filteröffnung, Hüllkurvenhub, Resonanz, Sättigung |
| `duration` | 0,04 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `fat`, `punchy`, `acid` | `fat` | Klangfarbe |
| `seed` | Zahl | 1 | Startphasen, Drift der Oszillatoren, LFO-Phase |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `fat`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi` wird
nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,05 s lang.

## Oszillatoren

Drei Oszillatoren, Sägezahn oder Rechteck, mit PolyBLEP geglättet und mit 96 kHz gerechnet. Die
Pulsbreite der Rechtecke schwankt mit dem LFO um ±6 %. Jeder Oszillator driftet für sich: Rauschen
durch einen Tiefpass bei 1,4 Hz, höchstens ±3,2 Cent.

## Filter

Vier einpolige Stufen in Reihe, jede mit tanh, und eine Rückkopplung vom Ausgang an den Eingang,
zweifach überabgetastet:

```
u   = tanh(Oszillatoren · Drive − k · tanh(s₄))
s_i = s_i + g' · (tanh(s_{i−1}) − tanh(s_i)),   s₀ = u
g'  = g / (1 + g),   g = min(0,82, tan(π f_c / (2 · SR)))
k   = 3,85 · Resonanz · (0,85 + 0,25 · v)        (Resonanzterm begrenzt auf 0,05 bis 0,92)
Drive = Drive_Preset · (0,7 + 0,6 · v),   v = velocity^1,65
f_c = (Grund · (0,45 + 1,4 · v) + Hub · (0,12 + 1,6 · v) · e_F) · (f₀ / 110 Hz)^0,55 · (1 + LFO-Tiefe · sin(2π · LFO-Tempo · t))
```

f_c ist auf 45 Hz bis 0,42 · SR begrenzt. Die Filterhüllkurve steigt mit der Zeitkonstante F-Attack
bis 1 und fällt mit F-Decay auf F-Sustain. Nach `duration` fällt sie 1,5-mal so schnell weiter.

Dahinter ein Hochpass gegen Gleichanteil bei 18 Hz. Die Lautstärke steigt mit der Zeitkonstante
Attack und fällt nach `duration` mit 0,32 · Release. Der Pegel ist zusätzlich
0,06 + 0,94 · velocity^1,38. Zwei frühe Reflexionen je Seite (8,7 und 19,3 ms links, 11,3 und
24,1 ms rechts) durch einen Tiefpass bei 2,6 kHz kommen mit 0,14 dazu. Am Ende 1,5 ms Einblendung,
8 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Oszillatoren (Wellenform, Cent, Pegel) | Filter Grund, Hub, Resonanz | F-Attack, Decay, Sustain | Attack, Release | Drive | LFO |
| --- | --- | --- | --- | --- | --- | --- |
| `fat` | Säge −7, 0,46; Säge +7, 0,44; Rechteck −1200, 0,34 | 140 Hz, 2400 Hz, 0,36 | 4 ms, 0,28 s, 0,22 | 3 ms, 0,14 s | 1,55 | 1,8 Hz, ±14 % |
| `punchy` | Säge −5, 0,50; Rechteck +5, 0,38; Säge 0, 0,32 | 160 Hz, 3600 Hz, 0,44 | 2 ms, 0,15 s, 0,16 | 2 ms, 0,11 s | 1,85 | 2,6 Hz, ±12 % |
| `acid` | Säge −3, 0,62; Säge +4, 0,28; Säge −1200, 0,18 | 190 Hz, 4400 Hz, 0,72 | 2 ms, 0,22 s, 0,14 | 2 ms, 0,12 s | 2,1 | 3,4 Hz, ±20 % |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `fat` | −3,5 dBFS | −7,4 dBFS | −19,8 dBFS |
| `punchy` | −3,8 dBFS | −8,1 dBFS | −19,5 dBFS |
| `acid` | −5,2 dBFS | −9,0 dBFS | −21,4 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 10⁻³ der Spitze,
größter Sprung von Sample zu Sample höchstens das 0,34-Fache der Spitze. 40 bis 60 ms vor dem
Pufferende liegt der Pegel 26 bis 42 dB unter der Spitze.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 60 ms.

## Grenzen

* Eine Stimme pro Aufruf, kein Portamento und kein Legato zwischen Tönen.
* Der Katalog spricht von drei leicht verstimmten Oszillatoren. Bei `fat` und `acid` liegt der
  dritte eine Oktave tiefer, bei `punchy` ist er gar nicht verstimmt.
* Die Filterstufen sind mit einem einfachen expliziten Schritt gerechnet, g ist auf 0,82 begrenzt.
  Die Rückkopplung bleibt mit höchstens k = 3,54 unter dem Wert 4, ab dem ein lineares
  Kaskadenfilter von selbst schwingt.
* Die Release-Zeit ist je Preset fest und kurz (0,11 bis 0,14 s).

## Quellen

Im Code sind keine Quellen angegeben.
