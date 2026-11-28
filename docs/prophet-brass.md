# Poly Brass Synth

Analoge Synthesizer-Bläser im Stil des Sequential Prophet-5. Drei leicht verstimmte Sägezähne mit
eigener Drift, einem kurzen Einschleifen von unten und spät einsetzendem Vibrato laufen durch eine
Sättigung und ein vierpoliges Tiefpassfilter aus zwei Zustandsvariablenfiltern. Die
Filterhüllkurve öffnet beim Anschlag langsam und gibt den typischen Bläser-Einsatz. Kein Sample.

Datei: `instruments/prophet-brass.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/prophet-brass.mjs';
// meta.range: [36, 84], meta.presets: ['classic', 'fanfare', 'soft']
const [left, right] = render({ midi: 60, velocity: 0.8, duration: 1.0, preset: 'classic', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 84 (C2 bis C6) | 60 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Filteröffnung, Hüllkurvenhub, Resonanz |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `classic`, `fanfare`, `soft` | `classic` | Klangfarbe |
| `seed` | Zahl | 1 | Startphasen, Drift, Vibratophase |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `classic`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi`
wird nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,08 s lang.

## Oszillatoren

Drei Sägezähne mit PolyBLEP. Der erste liegt links (0,72 links, 0,28 rechts), der zweite rechts,
der dritte in der Mitte. Jeder hat seine eigene Drift (Rauschen durch einen Tiefpass bei 1,1 Hz,
höchstens ±3,8 Cent). Alle drei teilen sich Einschleifen und Vibrato:

```
Einschleifen(t) = Scoop · e^(−t / τ_Scoop)                 (Cent)
Vibrato(t)      = Tiefe · w(t) · sin(2π · Tempo · t)      (Cent)
w(t)            = (t − 0,14 s) / 0,35 s, begrenzt auf 0 bis 1
```

## Filter

Vor dem Filter sättigt tanh(Drive · x). Danach zwei hintereinander geschaltete
Zustandsvariablenfilter (zusammen 24 dB pro Oktave), links mit 0,985 · f_c und rechts mit
1,015 · f_c:

```
f_c = (Grund · (0,55 + 0,85 · v) + Hub · (0,18 + 1,25 · v) · e_F) · (f₀ / 261,63 Hz)^0,5 · (1 + 0,08 · w(t) · sin(2π · Tempo · t))
v   = velocity^1,35,   f_c begrenzt auf 70 Hz bis 0,41 · SR
Dämpfung k = 2 − 1,55 · Resonanz · (0,85 + 0,2 · v)   (Resonanzterm begrenzt auf 0,05 bis 0,85)
```

Das Vibrato bewegt also auch die Filterfrequenz um ±8 %. Die Filterhüllkurve steigt mit der
Zeitkonstante 0,5 · F-Attack bis 1 und fällt mit F-Decay auf F-Sustain. Die Lautstärke steigt mit
0,45 · Attack. Nach `duration` fallen beide mit 0,34 · Release, die Filterhüllkurve 1,1-mal so
schnell. Der Pegel ist zusätzlich 0,05 + 0,95 · velocity^1,55.

Hinter dem Filter ein Hochpass gegen Gleichanteil bei 18 Hz und zwei frühe Reflexionen je Seite
(11 und 23 ms links, 14 und 29 ms rechts, über Kreuz gemischt, Tiefpass 3 kHz, Pegel 0,2). Am Ende
2 ms Einblendung, 10 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Oszillatoren (Cent, Pegel) | Filter Grund, Hub, Resonanz | F-Attack, Decay, Sustain | Attack, Release | Scoop, τ | Vibrato | Drive |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `classic` | −9, 0,48; +9, 0,48; 0, 0,16 | 260 Hz, 3400 Hz, 0,32 | 65 ms, 0,42 s, 0,44 | 28 ms, 0,24 s | −14 Cent, 32 ms | 5,2 Hz, ±4,5 Cent | 1,35 |
| `fanfare` | −13, 0,45; +12, 0,45; +3, 0,34 | 340 Hz, 4800 Hz, 0,38 | 48 ms, 0,36 s, 0,56 | 18 ms, 0,28 s | −18 Cent, 25 ms | 5,6 Hz, ±5,5 Cent | 1,6 |
| `soft` | −6, 0,46; +6, 0,46; −1200, 0,20 | 220 Hz, 1900 Hz, 0,20 | 110 ms, 0,58 s, 0,42 | 55 ms, 0,32 s | −8 Cent, 45 ms | 4,6 Hz, ±3,5 Cent | 1,15 |

Bei `soft` liegt der dritte Sägezahn eine Oktave tiefer.

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `classic` | −4,7 dBFS | −8,0 dBFS | −20,0 dBFS |
| `fanfare` | −3,9 dBFS | −5,9 dBFS | −19,0 dBFS |
| `soft` | −6,7 dBFS | −10,1 dBFS | −22,8 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 3·10⁻⁴ der Spitze,
größter Sprung von Sample zu Sample höchstens das 0,73-Fache der Spitze. 40 bis 60 ms vor dem
Pufferende liegt der Pegel 31 bis 47 dB unter der Spitze.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 40 ms.

## Grenzen

* Eine Stimme pro Aufruf. Der Katalog nennt die Bläser polyphon, Akkorde entstehen aber erst, wenn
  der Aufrufer mehrere Töne mischt.
* Kein Rauschen der Oszillatoren, keine Querverbindung zwischen Oszillatoren und Filter (Poly-Mod).
* Das Einschleifen läuft immer von unten und ist unabhängig von der Anschlagstärke.

## Quellen

Im Code sind keine Quellen angegeben.
