# Panflöte

Physikalisches Modell einer Panflöte. Jeder Ton hat sein eigenes Rohr, das unten verschlossen ist. Der Spieler bläst über die obere Kante, der Strahl schlägt an ihr hin und her und wird von den Druckwellen im Rohr gesteuert. Keine Samples.

Der Strahl, Atem und Zunge sind in [recorder.md](recorder.md) beschrieben (Abschnitt „Die Strahlmaschine“). Hier steht, was die Panflöte davon unterscheidet.

Dateien:

- `instruments/pan-flute.mjs`: das Instrument
- `instruments/pan-flute/tuning.mjs`: gemessene Stimmkorrektur, erzeugt mit `node instruments/recorder/calibrate.mjs pan-flute`
- `demos/pan-flute.mjs`: eine langsame Melodie in a-Moll auf der Nai über leise angeblasenen tiefen Rohren, schreibt `out/pan-flute.wav`

## Aufruf

```js
import { render } from './instruments/pan-flute.mjs';

const y = render({ midi: 81, velocity: 0.7, duration: 1.5, preset: 'nai', bend: 'scoop' });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 55 bis 93, auch gebrochen | 72 | Tonhöhe, wird auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen des Atems |
| `seed` | beliebige Zahl | 1 | Atemrauschen und Drift |
| `preset` | `'nai'`, `'siku'`, `'soft'` | `'nai'` | Spielweise |
| `vibrato` | `false`, `true`, 0 bis 2 | Preset | Atemvibrato |
| `articulation` | `'tongue'`, `'legato'` | `'tongue'` | gestoßen oder gebunden |
| `bend` | `'none'`, `'scoop'`, `'fall'` | `'none'` | Tonhöhengeste |

Ergebnis: `Float64Array`, Mono, 48 kHz, mit Ausklang, erstes und letztes Sample null. Unbekannte Werte für `preset`, `articulation` oder `bend` und nicht endliche Zahlen werfen einen Fehler.

## Gedacktes Rohr

Am verschlossenen Ende wird die Druckwelle ohne Vorzeichenwechsel reflektiert, am offenen mit. Eine Welle braucht deshalb zwei Umläufe für eine Periode, der Grundton liegt bei `c / 4L`, eine Oktave unter einem offenen Rohr gleicher Länge. Die Resonanzen liegen bei den ungeraden Vielfachen. Im Modell:

```
D = T/2 − τ_TP(f) − τ_DC(f),    e = −g · TP(Rohr(D))
```

Mit `g` = 0,9 und einem Verlusttiefpass bei `max(f_Preset + 40 Hz · (midi − 55), 3 f)`. Gemessen sind die geraden Teiltöne 35 bis 55 dB unter dem Grundton, der dritte liegt bei −5 bis −20 dB, der fünfte bei −13 bis −30 dB. Daher der hohle Klang, der die Panflöte von Querflöte und Blockflöte unterscheidet. Jedes Rohr spielt nur seinen Grundton, überblasen wird nicht. Die Strahllaufzeit ist 0,5 Perioden.

Der Spieler bläst über eine scharfe, offene Kante ohne Kernspalt, ein großer Teil der Luft geht daneben. Das Anblasgeräusch ist deshalb kräftig. Es läuft durch zwei Bandpässe, einen bei `1,8 kHz + f` und einen bei 5 kHz. Bei tiefen Rohren wird es mit `(f / 520 Hz)^0,7` leiser, sonst würde es den Ton dort zudecken. Gemessen liegt der Rauschanteil bei der Nai zwischen −16 dB (G3) und −28 dB (G6).

Die tiefen Rohre strahlen weniger ab, weil der abgestrahlte Schall die Ableitung des Flusses ist. Der Pegel `0,85 · Preset-Pegel · (523 Hz / f)^0,8 · (0,4 + 0,6 · velocity)` gleicht das aus, über den Tonumfang ändert sich der Effektivpegel um weniger als 1 dB je Oktave.

## Gesten

Kippt der Spieler die Flöte gegen die Unterlippe, deckt er die Öffnung teilweise ab und der Ton sinkt. Das Modell ändert dazu die Laufzeiten von Rohr und Strahl mit dem Tonhöhenverhältnis:

- `'scoop'`: der Ton beginnt einen Halbton tiefer und steigt in 0,18 s quadratisch auf die Zieltonhöhe
- `'fall'`: in den letzten 0,25 s fällt der Ton um bis zu zwei Halbtöne

## Presets

| | Nai | Siku | Leise |
|---|---|---|---|
| Vorbild | rumänische Panflöte, gebogene Reihe | Andenpanflöte aus Bambus | sanftes Anblasen |
| Verlusttiefpass `f_Preset` | 5 kHz | 3,8 kHz | 3,5 kHz |
| Versatz `b` | 0,6 | 0,7 | 0,6 |
| Rauschen am Strahl | 0,06 | 0,1 | 0,08 |
| Anblasgeräusch | 0,02 | 0,035 | 0,045 |
| Zunge (Druckstoß, Rauschstoß, Abklingzeit) | 0,7, 5, 25 ms | 1, 5, 35 ms | 0,3, 3, 40 ms |
| Vibrato | 5,5 Hz, ±7 % Druck | aus | 5 Hz, halbe Tiefe |
| Druck `P₀` | 0,5 + 0,5 v | 0,6 + 0,4 v | 0,42 + 0,25 v |

Die Siku wird mit hartem „tu“ und viel Luft gespielt, ohne Vibrato. Das leise Preset hat einen langsamen Anstieg (50 ms) und klingt vor allem nach Atem um einen weichen Kern.

## Messungen

- Tonhöhe nach der Korrektur, jeder Halbton, alle Presets, Anschlag 0,05 bis 1, andere Seeds als bei der Kalibrierung: größte Abweichung 3,4 Cent (Siku). Die langsame Atemdrift verschiebt den Ton um ein bis zwei Cent. Ohne Korrektur liegt das Modell 15 bis 32 Cent zu tief.
- Register: kein Ton springt auf eine andere Resonanz.
- Ein Ton von 1 s rechnet in etwa 50 ms.
