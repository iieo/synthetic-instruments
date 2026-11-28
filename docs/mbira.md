# Mbira

Ein Lamellophon aus Simbabwe: geschmiedete Metallzungen auf einem Hartholzbrett, oft in einer
Kalebasse, mit losen Schnarrern, die beim Anschlag mitklirren. Im Modell ist die Zunge eine Summe von
sechs abklingenden Moden, das Schnarren ein gefiltertes Rauschen, das von der Schwingung der Zunge
gesteuert wird. Kein Sample. Ausgabe in Stereo.

Datei: `instruments/mbira.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/` gibt es
nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/mbira.mjs';
// meta.presets: ['buzz', 'clean', 'gourd'], meta.range: [45, 84]
const [left, right] = render({ midi: 64, velocity: 0.8, preset: 'buzz', seed: 1 });
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 45 bis 84 (A2 bis C6), Standard 64 | Tonhöhe. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Anschlagstärke: Pegel, Obertöne, Schnarren |
| `duration` | 0,08 bis 20 s, Standard 1,6 | Verlängert nur den Puffer, siehe unten |
| `preset` | `buzz`, `clean`, `gourd`, Standard `buzz` | mit Schnarrern, ohne, in der Kalebasse |
| `seed` | Zahl, Standard 1 (abgerundet) | Aufspaltung des Grundtons, Lage der Obertöne, Rauschen |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `buzz` zurück. Gleiche Parameter ergeben dieselben
Samples.

Der Puffer ist duration plus 1,15 s · (330 Hz / f₀)^0,35 lang (0,55 bis 1,8 s). Die Zunge klingt frei
ab, eine Dämpfung gibt es nicht. Am Pufferende wird linear über 40 ms ausgeblendet.

## Zunge

Die Zeitkonstante des Grundtons ist τ = 0,85 s · (330 Hz / f₀)^0,4, begrenzt auf 0,32 bis 1,35 s.
Mit v = velocity und b = 0,25 + 1,35 · v^1,35:

| Mode | Verhältnis | Pegel | Zeitkonstante | Panorama |
| --- | --- | --- | --- | --- |
| 1a | 1 − d | 0,66 | τ | −0,12 |
| 1b | 1 + d | 0,64 | 0,96 τ | +0,16 |
| 2 | 2,002 ± 0,004 | 0,26 · b | 0,48 τ | +0,14 |
| 3 | 2,99 ± 0,01 | 0,24 · b | 0,36 τ | −0,20 |
| 4 | 5,75 ± 0,06 | 0,22 · v^1,5 | 0,14 τ | +0,24 |
| 5 | 9,1 ± 0,125 | 0,14 · v^1,7 | 0,06 τ | −0,26 |

d liegt je Seed zwischen 0,0008 und 0,0011, die beiden Grundtonmoden schweben also langsam und liegen
im Mittel genau auf f₀. Moden ab 0,44 · fs entfallen. Jede Mode ist ein rotierender komplexer Zeiger,
eingeblendet als Kosinus über (2,2 ms − 1,4 ms · v), mindestens 8 Samples. Ein Klick von 130 Samples
(Bandpass 2800 Hz + 2000 Hz · v, Q 1,4, Pegel 0,28 + 0,55 · v) steht für Daumen oder Nagel.

## Schnarrer

Ein Hüllkurvenfolger misst den Betrag der Zungensumme (sofort steigend, mit 14 ms fallend). Was über
0,06 liegt, treibt das Schnarren:

```
chatter = max(0, Hüllkurve − 0,06) · (0,55 + 0,45 · |sin(0,025 n + 7 · Zunge)|)
```

Damit werden zwei Rauschbänder moduliert, bei 3400 Hz + 800 Hz · v (Q 2,2) und 6200 Hz + 1200 Hz · v
(Q 2,6), links und rechts verschieden gemischt, mal Schnarranteil · (0,4 + 0,9 · v). Der
Schnarranteil ist 0,52 bei `buzz`, 0,20 bei `gourd` und 0 bei `clean`.

## Brett, Kalebasse und Ausgang

Vier Glockenfilter, links und rechts leicht verschieden:

| Resonanz | links | rechts | Q | Anhebung |
| --- | --- | --- | --- | --- |
| 1 | 165 Hz | 172 Hz | 2,6 | +3,6 / +3,4 dB |
| 2 | 345 Hz | 360 Hz | 3,2 | +3,0 / +2,8 dB |
| 3 | 740 Hz | 775 Hz | 3,2 | +2,2 / +2,1 dB |
| 4 | 1580 Hz | 1640 Hz | 2,8 | +1,8 / +1,7 dB |

Bei `gourd` werden die ersten beiden Anhebungen mit 1,55 multipliziert. Danach Tiefpass bei 2200 Hz
(`gourd` 1800 Hz) + 7500 Hz · v^1,45 (1400 bis 14 000 Hz, rechts 3 % höher), Hochpass bei 80 Hz,
Pegel 0,04 + 0,96 · v^1,55. Frühe Reflexionen links bei 8, 17 und 28 ms, rechts bei 10, 20 und 32 ms
(Anteil 0,15, bei `gourd` 0,20). Faktor 0,54 (`gourd` 0,48), weicher Begrenzer ab 0,84 bis höchstens
0,91.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | lautester Fall bei velocity 0,3 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- | --- |
| `buzz` | −0,8 dBFS | −3,2 dBFS | −18,7 dBFS | 0,48 | 2,37 bis 3,29 s | höchstens 25 ms |
| `clean` | −1,7 dBFS | −5,0 dBFS | −19,1 dBFS | 0,36 | 2,37 bis 3,29 s | höchstens 9 ms |
| `gourd` | −1,0 dBFS | −5,1 dBFS | −18,5 dBFS | 0,37 | 2,37 bis 3,29 s | höchstens 14 ms |

Bei velocity 0,3, 0,6 und 1 über jede dritte Taste (Seed 1) erreichen bei `buzz` 7 von 42 Tönen den
Begrenzer, bei `gourd` 2, bei `clean` keiner. Kein ungültiger Wert, erstes und letztes Sample sind 0,
der Gleichanteil liegt unter 3 · 10⁻⁶.

## Grenzen

* Die Schnarrer sind kein Stoßmodell. Rauschen wird von der Lautstärke der Zunge über einer festen
  Schwelle aufgetastet. Weil die Schwelle absolut ist, schnarrt ein leiser Ton kaum.
* Der Katalog nennt Metallplättchen oder Muscheln. Beides klingt im Code gleich.
* Die Kalebasse ist eine stärkere Anhebung zweier fester Resonanzen mit mehr Raum, kein eigener
  Resonator.
* `duration` hält und dämpft nichts.

## Quellen

Der Code nennt keine Quellen.
