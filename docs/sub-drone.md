# Cinematic Sub Drone

Ein tiefes, filmisches Bassfundament. Ein sauberer Sinus mit leichter zweiter Harmonischer bildet
den Sub-Bass, darüber liegen fünf metallische Teiltöne, die sich links und rechts gegenseitig in
der Phase modulieren und langsam im Pegel atmen. Nur die Teiltöne laufen durch ein resonantes
Tiefpassfilter mit LFO und einen breiten Stereoraum, der Sub bleibt in der Mitte. Kein Sample.

Datei: `instruments/sub-drone.mjs`. Mitbenutzt werden `SR`, `midiToHz` und `rng` aus
`lib/audio.mjs`. Ein eigenes Demo-Skript gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/sub-drone.mjs';
// meta.range: [24, 60], meta.presets: ['abyss', 'metal', 'pulse']
const [left, right] = render({ midi: 36, velocity: 0.8, duration: 4.0, preset: 'abyss', seed: 1 });
// zwei Float64Array, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
| --- | --- | --- | --- |
| `midi` | 24 bis 60 (C1 bis C4) | 36 | Grundton, gleichstufig mit A = 440 Hz |
| `velocity` | 0,02 bis 1 | 0,8 | Pegel, Sättigung des Subs, Lautstärke und Modulation der Teiltöne, Filteröffnung |
| `duration` | 0,05 bis 20 s | 1,0 | Haltedauer, danach Release |
| `preset` | `abyss`, `metal`, `pulse` | `abyss` | Klangfarbe |
| `seed` | Zahl | 1 | Startphasen von Sub, Teiltönen, Modulation und LFO, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt. Eine Eingabeprüfung gibt es nicht: Eine
nicht endliche Zahl oder Text bei `midi` oder `velocity` ergibt einen Puffer aus NaN. Ein unbekannter
Name bei `preset` spielt `abyss`, ein `preset`, das kein Text ist, wirft einen TypeError. `midi` wird
nicht gerundet. Gleicher Seed, gleiche Samples.

Der Puffer ist `duration` + Release + 0,08 s lang.

## Sub

```
Sub = tanh((sin(φ₁) + 0,22 · sin(2 · φ₂)) · (1,05 + 0,45 · v)) · Sub-Pegel
φ₁ läuft mit f₀, φ₂ mit 1,003 · f₀,   v = velocity^1,5
```

Die zweite Harmonische liegt also leicht neben 2 · f₀ und schwebt langsam gegen den Grundton.

## Teiltöne

Fünf Teiltöne auf den Verhältnissen des Presets. Der rechte Kanal liegt je Teilton um
0,22 % + 0,12 % · k höher als der linke (k = 0 bis 4). Jeder Kanal wird mit der halben Phase des
anderen moduliert:

```
links_k  = sin(φL_k + I_k · sin(φR_k / 2))
rechts_k = sin(φR_k + I_k · sin(φL_k / 2))
I_k      = (0,15 + 1,35 · v) · (1 + 0,15 · k)
Pegel_k  = A_k · (0,55 + 0,45 · sin(2π · (0,28 + 0,23 · k) Hz · t + Phase))
```

Die Summe wird mit Teilton-Pegel · (0,12 + 1,45 · v) skaliert. Dazu kommt ein tiefes Rauschen
(Tiefpass 180 Hz, Pegel 0,08), links positiv und rechts negativ gemischt.

Ein zweipoliges Zustandsvariablenfilter (Tiefpass, Dämpfung k = 2 − 1,6 · Resonanz) filtert nur
diese Schicht:

```
f_c = (Grund · (0,6 + 0,4 · v) + Hub · velocity²) · (1 + LFO-Tiefe · sin(2π · LFO-Tempo · t))
f_c begrenzt auf 75 Hz bis 0,38 · SR
```

Für den Raum werden die gefilterten Teiltöne über Kreuz verzögert (19 und 37 ms links, 23 und 47 ms
rechts) und mit 0,32 zugemischt.

## Hüllkurve und Ausgang

Derselbe LFO moduliert den gesamten Pegel, Sub eingeschlossen: Faktor
1 − P / 2 + P / 2 · sin(LFO), P ist die Pulstiefe. Die Lautstärke steigt mit 0,42 · Attack und fällt
nach `duration` mit 0,34 · Release. Der Pegel ist zusätzlich 0,05 + 0,95 · velocity^1,55. Am Ende
5 ms Einblendung, 15 ms Ausblendung und eine weiche Begrenzung ab 0,73 auf höchstens 0,86.

## Presets

| Preset | Teiltonverhältnisse | Amplituden | Sub / Teiltöne | Filter Grund, Hub, Resonanz | LFO, Filtertiefe | Pulstiefe | Attack, Release |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `abyss` | 2, 2,996, 4,012, 5,41, 7,03 | 0,46 bis 0,18 | 0,48 / 0,56 | 140 Hz, 2400 Hz, 0,40 | 0,55 Hz, ±45 % | 0,14 | 0,18 s, 0,55 s |
| `metal` | 1,5, 2,76, 4,07, 5,43, 6,89 | 0,44 bis 0,20 | 0,42 / 0,64 | 200 Hz, 3000 Hz, 0,52 | 0,85 Hz, ±50 % | 0,16 | 0,14 s, 0,60 s |
| `pulse` | 2, 3,01, 4, 6,02, 8,05 | 0,48 bis 0,16 | 0,46 / 0,56 | 160 Hz, 2600 Hz, 0,48 | 2,2 Hz, ±58 % | 0,32 | 0,10 s, 0,45 s |

`metal` hat die am weitesten von ganzen Zahlen entfernten Verhältnisse und klingt am meisten nach
Metall. `pulse` hat einen schnellen LFO und pumpt deutlich.

## Messwerte

Prüfung über jede dritte Taste, velocity 0,3 und 1, Seeds 1 und 2, `duration` 1 s:

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 |
| --- | --- | --- | --- |
| `abyss` | −2,7 dBFS | −6,3 dBFS | −24,2 dBFS |
| `metal` | −2,1 dBFS | −6,4 dBFS | −24,9 dBFS |
| `pulse` | −2,0 dBFS | −6,6 dBFS | −24,8 dBFS |

Kein ungültiger Wert, erstes und letztes Sample exakt 0, größter Sprung von Sample zu Sample
höchstens das 0,18-Fache der Spitze. Der Mittelwert der Ausgabe liegt bei bis zu 2 % der Spitze,
ein Hochpass gegen Gleichanteil fehlt. 40 bis 60 ms vor dem Pufferende liegt der Pegel 27 bis 31 dB
unter der Spitze, dann blendet der Puffer in 15 ms aus. Tonhöhe des Grundtons höchstens 2 Cent
daneben.

Rechenzeit: eine 1-Sekunden-Note höchstens etwa 55 ms.

## Grenzen

* Die Filterfrequenz folgt nicht der Tonhöhe und hat keine Hüllkurve, nur den LFO.
* Das Release ist am Pufferende noch hörbar und wird mit einer kurzen Blende beendet.
* Die Atembewegung der Teiltöne hat feste Tempi (0,28 bis 1,2 Hz) und ändert sich nicht mit
  `duration`.

## Quellen

Im Code sind keine Quellen angegeben.
