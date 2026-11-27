# String Machine

`instruments/string-machine.mjs` ist eine Streichermaschine der Siebziger. Innen steckt eine
elektronische Orgel: Ein einziger Takt wird für jede Taste heruntergeteilt, jede Taste schaltet
einen Sägezahn durch, ein festes Formantfilter färbt ihn. Den typischen breiten Klang macht erst
das Ensemble danach, drei Eimerkettenspeicher (BBD), deren Verzögerung zwei LFOs mit gegeneinander
versetzter Phase bewegen. Die Maschine ist voll polyfon, jede Taste ist eine eigene Note.

Umfang: MIDI 24 bis 96, je Preset enger (`meta.ranges`). Ausgabe stereo, 48 kHz.

```js
import { render, meta } from './instruments/string-machine.mjs';
// meta.presets: ['strings', 'cello', 'brass', 'vox']
const [L, R] = render({ preset: 'strings', midi: 69, velocity: 0.8, duration: 2 });
const dry = render({ preset: 'cello', midi: 45, duration: 1, ensemble: 0, attack: 0.01 });
```

| Name | Bedeutung |
| --- | --- |
| `preset` | `strings`, `cello`, `brass` oder `vox` |
| `midi` | Tonhöhe 24 bis 96, auf ganze Halbtöne gerundet |
| `velocity` | 0 bis 1. Die Tastatur ist nicht anschlagdynamisch, der Wert wirkt als Lautstärke, bei `brass` öffnet er zusätzlich das Filter |
| `duration` | Haltezeit in Sekunden, 0,02 bis 30 |
| `seed` | Phase der Teilerkette und der Ensemble-LFOs |
| `ensemble` | 0 bis 1, Anteil der drei BBD-Linien gegenüber dem trockenen Orgelsignal. Ohne Angabe die Vorgabe des Presets |
| `attack`, `release` | Zeitkonstanten der Tastung in Sekunden. Ohne Angabe die Vorgabe des Presets |

Ergebnis ist `[left, right]` als `Float64Array`.

## Signalfluss

```
Takt 2,00024 MHz -> 12 Teiler -> Flipflop-Kette (4x überabgetastet, PolyBLEP)
  -> Fußlagen 16' 8' 4' als Treppen-Sägezahn -> Dezimation
  -> Hochpass -> (Filterhüllkurve bei brass) -> Tiefpass + Formant-Bandpässe -> RC-Tastung
  -> 3 BBD-Linien -> Stereomatrix -> Seitensignal-Hochpass 110 Hz -> Ausgang
```

### Teiler und Stimmung

Ein Quarzoszillator mit `f_clk = 2 000 240 Hz` läuft in zwölf Zähler, die durch ganze Zahlen
teilen und so die oberste Oktave C8 bis H8 liefern:

| Ton | C | Cis | D | Dis | E | F | Fis | G | Gis | A | Ais | H |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Teiler | 478 | 451 | 426 | 402 | 379 | 358 | 338 | 319 | 301 | 284 | 268 | 253 |

Jede tiefere Oktave ist ein Flipflop, also eine Halbierung:

```
f(m) = f_clk / (N_pc · 2^k),   k = (108 + pc − m) / 12
```

Die ganzzahligen Teiler legen jeden Ton bis etwa 1,2 Cent neben die gleichstufige Stimmung, in jeder
Oktave gleich. Gemessen über alle Presets bei abgeschaltetem Ensemble: −1,2 bis +1,2 Cent.

### Treppen-Sägezahn

Die Flipflop-Kette liefert für eine Taste Rechtecke bei `f`, `2f`, `4f` und so weiter, alle aus
derselben Phase abgeleitet. Ein Widerstandsnetz summiert sie mit halbierten Gewichten:

```
s(t) = ½ · Σ_k 2^(−k) · sq(2^k · f · t),   k = 0 … 5
```

Das ist ein fallender Sägezahn aus 64 Stufen. Die Stufen sind keine Näherung, die Schaltung macht
es genauso. Jedes Rechteck ist mit PolyBLEP band-begrenzt und läuft mit 192 kHz, Rechtecke oberhalb
von 0,22 · 192 kHz entfallen. Die Fußlagen 16', 8' und 4' sind dieselbe Treppe eine Oktave tiefer
oder höher, aus derselben Kette abgegriffen und mit den Pegeln des Presets gemischt.

### Formantfilter und Tastung

Nach der Dezimation auf 48 kHz folgen ein Hochpass, ein zweistufiger Tiefpass als Durchgangsweg
und parallel zwei bis vier Bandpässe (Zustandsvariablenfilter), deren Spitzenverstärkung das
Preset vorgibt. Bei `brass` läuft vorher ein Tiefpass mit eigener Hüllkurve, der beim Anschlag
von 500 Hz auf bis zu 3,8 kHz aufgeht und auf 45 % zurückfällt.

Die Tastung lädt und entlädt einen Kondensator:

```
gehalten:   e += (1 − e) · (1 − e^(−1/(attack · SR)))
losgelassen: e −= e · (1 − e^(−1/(release · SR)))
```

Nach sechs Zeitkonstanten (−52 dB) ist die Note zu Ende, eine kurze Halbkosinus-Blende bringt sie
exakt auf null.

### Ensemble

Das Signal läuft in drei Eimerkettenspeicher. Jeder hat Tiefpässe vor und nach der Kette
(Butterworth vierter Ordnung bei 9 kHz) und eine weiche Begrenzung am Eingang, wie sie der Kompander
einer echten Kette hat. Die Verzögerung jeder Linie ist

```
d_k(t) = 6,2 ms + 1,5 ms · sin(2π · 0,63 Hz · t + φ_k) + 0,21 ms · sin(2π · 6,1 Hz · t + φ_k),
φ_k = 0, 120°, 240°
```

Der langsame LFO verstimmt jede Linie um bis zu etwa 10 Cent, der schnelle um etwa 14 Cent. Weil
die drei Linien um 120° versetzt laufen, heben sich die Tonhöhenschwankungen in der Summe fast auf,
die Klangfarbe bewegt sich aber ständig. Bei `vox` sind beide Tiefen größer. Die Stereomatrix legt
Linie 1 nach links, Linie 2 nach rechts und Linie 3 in beide Seiten. Unter 110 Hz ist das
Ergebnis mono.

Die mittlere Tonhöhe mit vollem Ensemble, gezählt über Nulldurchgänge in 6,3 s, weicht um
höchstens 1,2 Cent ab, so viel wie der Teiler allein.

## Presets

| Preset | Fußlagen | Attack / Release | Formanten | Ensemble |
| --- | --- | --- | --- | --- |
| `strings` | 8' + 4' | 0,16 s / 0,45 s | 420 Hz, 1,25 kHz, 2,9 kHz | voll |
| `cello` | 16' + 8' | 0,12 s / 0,35 s | 240 Hz, 620 Hz, 1,5 kHz | 0,85 |
| `brass` | 16' + 8' + 4' | 45 ms / 0,22 s | 1,05 kHz, dazu Filterhüllkurve | 0,45 |
| `vox` | 8' + 4' | 0,3 s / 0,6 s | schmal bei 680 Hz, 1,08 kHz, 2,6 kHz, 3,3 kHz | voll, tiefer |

## Pegel

Feste Verstärkung je Preset, keine Normalisierung pro Note. Bei Velocity 1 und mittlerer Lage
liegen die Spitzen um −4 dBFS. Eine Sicherheitsdecke bei −1 dBFS greift nur in Extremlagen.

## Demo

`node demos/string-machine.mjs` schreibt `out/string-machine.wav`: eine Akkordfolge in a-Moll mit
96 BPM, zuerst die Streicher allein, dann mit Cello im Bass, Chor und kurzen Bläsereinsätzen.

## Quellen

- V. Välimäki, A. Huovilainen: Antialiasing Oscillators in Subtractive Synthesis. IEEE Signal
  Processing Magazine 24(2), 2007.
- J. O. Smith: Physical Audio Signal Processing, Kapitel Delay Effects (Chorus, Flanger). 2010.
- C. Raffel, J. Smith: Practical Modeling of Bucket-Brigade Device Circuits. DAFx 2010.

Der Code ist eigenständig geschrieben. Aus den Quellen stammen nur Verfahren, kein Code.
