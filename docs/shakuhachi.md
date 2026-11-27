# Shakuhachi

Physikalisches Modell einer Shakuhachi, der japanischen Längsflöte aus Bambus, in der üblichen Länge 1,8 Shaku (Grundton D4). Der Spieler bläst gegen die schräg angeschnittene Kante am oberen Ende. Das Rohr ist an beiden Enden offen. Keine Samples.

Der Strahl, das Rohr, Atem und Zunge sind in [recorder.md](recorder.md) beschrieben (Abschnitt „Die Strahlmaschine“). Hier steht, was die Shakuhachi davon unterscheidet.

Dateien:

- `instruments/shakuhachi.mjs`: das Instrument
- `instruments/shakuhachi/tuning.mjs`: gemessene Stimmkorrektur, erzeugt mit `node instruments/recorder/calibrate.mjs shakuhachi`
- `demos/shakuhachi.mjs`: freie Phrasen im Stil eines Honkyoku mit Meri, Nayashi, Muraiki und Yuri, schreibt `out/shakuhachi.wav`

## Aufruf

```js
import { render } from './instruments/shakuhachi.mjs';

const y = render({ midi: 67, velocity: 0.6, duration: 2.5, preset: 'kinko', bend: 'nayashi', vibrato: true });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 62 bis 93, auch gebrochen | 69 | Tonhöhe, wird auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen des Atems |
| `seed` | beliebige Zahl | 1 | Atemrauschen und Drift |
| `preset` | `'kinko'`, `'muraiki'`, `'jinashi'` | `'kinko'` | Spielweise und Bauart |
| `vibrato` | `false`, `true`, 0 bis 2 | aus | Yuri, `true` sind ±0,3 Halbtöne, eine Zahl skaliert das |
| `articulation` | `'tongue'`, `'legato'` | `'tongue'` | gestoßen oder gebunden |
| `bend` | `'none'`, `'meri'`, `'kari'`, `'nayashi'`, `'fall'` | `'none'` | Biegen mit dem Kinn |

Ergebnis: `Float64Array`, Mono, 48 kHz, mit Ausklang, erstes und letztes Sample null. Unbekannte Werte für `preset`, `articulation` oder `bend` und nicht endliche Zahlen werfen einen Fehler.

## Modell

Register: Otsu von D4 bis C♯5 auf der ersten Resonanz, Kan von D5 bis C♯6 überblasen auf der zweiten, darüber (Daikan) auf der dritten. Die Strahllaufzeit ist im Otsu 0,55 Perioden, im Kan 0,5, beide werden zum oberen Ende des Registers um 0,06 kürzer. Im Daikan sind es 0,45. Mit einer festen Laufzeit fielen einzelne Töne am Rand des Kan bei manchen Seeds auf die erste Resonanz zurück (D5, D♯5, C6).

Die Kante der Shakuhachi hat keine Lippenplatte und keinen Kernspalt. Der Spieler formt den Strahl frei mit den Lippen, viel Luft geht an der Kante vorbei. Gegenüber der Querflöte ist deshalb das Rauschen am Strahl etwa doppelt so stark, das Anblasgeräusch drei- bis siebenmal so laut, und der Verlusttiefpass liegt tiefer (Bambus mit Knoten statt glattes Metall):

```
f_TP = max(f_Preset · k_meri + 40 Hz · (midi − 62), 2,5 f)
f_Abstrahlung = min(4 kHz, 2,5 f + 600 Hz) · k_meri
```

Damit der Ton auch leise sicher anspricht, ist der Antrieb `G` = 0,6 (Querflöte 0,4). Verlust `g` = 0,91, `s` = 1,5, `a` = 0,3. Das Anblasgeräusch läuft durch Bandpässe bei `1,4 kHz + f` und 4,5 kHz. Pegel `1,6 · Preset-Pegel · (440 Hz / f)^0,6 · (0,4 + 0,6 · velocity)`.

## Meri, Kari und Yuri

Senkt der Spieler das Kinn, deckt er mehr von der Öffnung ab. Der Ton wird tiefer (Meri) und dunkler, weil die Kante schlechter angeblasen wird. Hebt er das Kinn, wird der Ton höher (Kari). Gehaltenes Meri und Kari stimmen den ganzen Ton um, Nayashi und Fall ändern die Laufzeit von Rohr und Strahl mit dem Tonhöhenverhältnis während des Tons. Bei Meri sinken in den ersten beiden Registern außerdem beide Tiefpässe (`k_meri` = 0,75 für den Verlust, 0,8 für die Abstrahlung) und das Rauschen steigt um 30 %. Im Daikan bleibt der Klang unverändert, weil die Note mit der dunkleren Schleife dort auf die vierte Resonanz sprang.

| `bend` | Verlauf |
|---|---|
| `'meri'` | ganzer Ton einen Halbton tiefer, dunkler |
| `'kari'` | ganzer Ton einen Viertelton höher |
| `'nayashi'` | beginnt 1,2 Halbtöne tief und hebt sich langsam: `−1,2 · (1 − t/T)^1,5` mit `T = min(0,9 s; 0,6 · duration + 0,05 s)` |
| `'fall'` | in den letzten 0,3 s fällt der Ton um bis zu 1,5 Halbtöne |

Yuri ist das Vibrato der Shakuhachi. Der Spieler bewegt dabei den Kopf, das ändert die Abdeckung und damit die Tonhöhe, nicht den Druck. Das Modell moduliert deshalb die Tonhöhe: 3,8 Hz, Einsatz nach 0,3 s, in 0,5 s voll. Es ist standardmäßig aus, weil es im Spiel gezielt auf einzelnen Tönen sitzt.

## Presets

| | Kinko | Muraiki | Jinashi |
|---|---|---|---|
| Vorbild | lackierte Bohrung, ruhiger Ton | explosiver Atem | rohes Bambusrohr ohne Paste |
| Verlusttiefpass `f_Preset` | 3,4 kHz | 3 kHz | 2,5 kHz |
| Versatz `b` | 0,7 | 0,75 | 0,8 |
| Rauschen am Strahl | 0,07 | 0,14 | 0,1 |
| Anblasgeräusch | 0,035 | 0,08 | 0,05 |
| Druckstoß, Abklingzeit | 0,5, 40 ms | 0,8, 80 ms | 0,6, 40 ms |
| Rauschstoß, Abklingzeit | 3, 30 ms | 1,8, 120 ms | 4, 30 ms |
| Drift | 1,2 % | 1,2 % | 2 % |

Beim Muraiki bläst der Spieler die Kante mit Absicht zu stark an, der Atem überdeckt den Einsatz für etwa eine Zehntelsekunde und bleibt unter dem Ton hörbar. Gemessen liegt die Spitze des Einsatzes etwa 5 dB über dem gehaltenen Ton, der Rauschanteil im gehaltenen Ton bei −6 bis −16 dB (Kinko −14 bis −24 dB).

## Messungen

- Ohne Korrektur liegt der Ton im Otsu 20 bis 30 Cent zu tief, im Kan etwa 11 Cent, im Daikan 1 Cent darüber. Mit der Tabelle: größte Abweichung 4,2 Cent über alle Halbtöne, Presets und Anschlagstärken 0,05 bis 1, mit anderen Seeds als bei der Kalibrierung. Die Ausreißer kommen von der langsamen Atemdrift (Jinashi, ein Seed), sonst bleibt es unter 2,5 Cent.
- Meri liegt 97 bis 103 Cent unter dem Ton, Kari 47 bis 53 Cent darüber.
- Register: jeder Halbton, drei Anschlagstärken, gestoßen und gebunden, sechs Seeds: kein Ton läuft auf einer falschen Resonanz. Mit Meri sprang in 2304 Versuchen ein Ton einmal (F6, gebunden, volle Stärke) auf die vierte Resonanz.
- Ansprache: bei `velocity` 0,05 steht der Ton nach etwa 0,1 s, bei voller Stärke nach etwa 50 ms.
- Ein Ton von 1 s rechnet in etwa 50 ms.
