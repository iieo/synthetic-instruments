# Formant-Vocoder

Ein obertonreicher Träger aus Sägezahn, Puls und Sub-Sägezahn läuft durch zwölf resonante
Bandpässe. Ihre Pegel folgen den Formanten der Vokale A, E, I, O und U und wandern langsam von Vokal
zu Vokal. So klingt der Synthesizer, als würde er Vokale singen. Ein Sprachsignal als Modulator
gibt es nicht. Kein Sample.

Datei: `instruments/vocoder-synth.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/vocoder-synth.mjs';
// meta.range: [36, 84], meta.presets: ['robot', 'choir', 'sweep']
const [left, right] = render({ midi: 57, velocity: 0.8, duration: 2.0, preset: 'choir', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 36 bis 84 (C2 bis C6) | 57 | Tonhöhe, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Helligkeit des Trägers, Pegel der oberen Bänder, Atemrauschen |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `robot`, `choir`, `sweep` | `robot` | Klangfarbe und Vokalfolge |
| `seed` | Zahl | 1 | Startphasen, Startpunkt in der Vokalfolge, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `robot`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi` wird
nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,06 s lang.

## Träger

```
Träger = 0,48 · Sägezahn(f₀ · d₁) + 0,42 · Puls(f₀ · d₂, Pulsbreite) + 0,16 · Sägezahn(f₀ · d₁ / 2) + Atem
Atem   = Rauschen · Rauschpegel · (0,4 + 0,9 · v),   v = velocity^1,45
```

Alle Wellenformen mit PolyBLEP. Ein Vibrato mit 4,8 Hz verschiebt die Tonhöhe um ±0,1 % (bei
`choir` ±0,28 %). Der Träger läuft durch einen einpoligen Tiefpass bei 900 Hz + 7,5 kHz · v
(0,6 bis 10 kHz), leise Töne klingen dadurch dunkler.

## Filterbank

Zwölf Bandpässe (Zustandsvariablenfilter) bei 180, 270, 400, 580, 820, 1150, 1580, 2150, 2850,
3650, 4600 und 5800 Hz, alle mit der Güte des Presets. Die Bänder liegen abwechselnd links und
rechts, um ±(0,28 + 0,03 · b).

Der Pegel eines Bandes bei der Frequenz f ergibt sich aus den drei Formanten des aktuellen Vokals,
je eine Glockenkurve über dem Logarithmus der Frequenz:

```
G(f) = 0,06 + e^(−½ (log₂(f/F1) / 0,36)²) + 0,85 · e^(−½ (log₂(f/F2) / 0,32)²) + 0,58 · e^(−½ (log₂(f/F3) / 0,34)²)
```

Die Bänder ab 820 Hz werden mit 0,25 + 1,15 · v gewichtet, die unteren vier mit 0,82 + 0,25 · v.
Ein harter Anschlag öffnet also die oberen Formanten.

| Vokal | F1 | F2 | F3 |
| --- | --- | --- | --- |
| A | 730 Hz | 1090 Hz | 2440 Hz |
| E | 530 Hz | 1840 Hz | 2480 Hz |
| I | 270 Hz | 2290 Hz | 3010 Hz |
| O | 570 Hz | 840 Hz | 2410 Hz |
| U | 300 Hz | 870 Hz | 2240 Hz |

Alle 16 Samples rückt die Position in der Vokalfolge um Morph-Tempo · 16 / SR weiter. Zwischen zwei
Vokalen werden F1 bis F3 mit einer weichen S-Kurve (3x² − 2x³) überblendet. Am Ende der Folge
beginnt sie von vorn. Wo in der Folge ein Ton beginnt, bestimmt der Seed.

## Ausgang

Die Summe der Bänder läuft je Kanal durch tanh(1,15 · x). Die Lautstärke steigt mit 0,45 · Attack
und fällt nach `duration` mit 0,34 · Release, dazu der Pegel 0,06 + 0,94 · velocity^1,25. Zwei
frühe Reflexionen über Kreuz (11 ms mit 0,14, 23 ms mit 0,08). Am Ende 2 ms Einblendung, 10 ms
Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Verstimmung d₁, d₂ | Pulsbreite | Güte | Vokalfolge | Morph-Tempo | Attack, Release | Rauschpegel |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `robot` | −2, +2 Cent | 0,38 | 7,5 | A, E, O, I | 1,4 Vokale/s | 15 ms, 0,18 s | 0,06 |
| `choir` | −9, +9 Cent | 0,48 | 6,0 | A, O, U, E | 0,65 Vokale/s | 90 ms, 0,36 s | 0,04 |
| `sweep` | −6, +7 Cent | 0,28 | 8,5 | U, O, A, E, I | 1,9 Vokale/s | 25 ms, 0,26 s | 0,08 |

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `robot` | −2,0 dBFS | −9,2 dBFS | −16,4 dBFS |
| `choir` | −1,8 dBFS | −7,8 dBFS | −16,0 dBFS |
| `sweep` | −2,7 dBFS | −9,9 dBFS | −17,0 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, Gleichanteil unter 2·10⁻³ der Spitze,
größter Sprung von Sample zu Sample höchstens das 0,37-Fache der Spitze. 40 bis 60 ms vor dem
Pufferende liegt der Pegel 24 bis 35 dB unter der Spitze, dann blendet der Puffer in 10 ms aus.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 45 ms.

## Grenzen

* Kein Vocoder im engeren Sinn: Es gibt kein Modulatorsignal und keine Hüllkurvenfolger. Die
  Bandpegel werden aus einer festen Tabelle von Vokalformanten berechnet.
* Die Vokalfolge läuft mit festem Tempo, sie lässt sich nicht von außen steuern und folgt keinem
  Text.
* Das tiefste Band liegt bei 180 Hz. Bei den tiefsten Tönen (C2, 65 Hz) liegen Grundton und
  zweite Harmonische darunter und kommen nur gedämpft durch.
* Das Release wird am Pufferende mit einer kurzen Blende beendet.

## Quellen

Im Code sind keine Quellen angegeben.
