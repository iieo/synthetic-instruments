# Kontrabass gestrichen

Ein einzelner aufgenommener Kontrabass mit dem Bogen gestrichen, mit Vibrato. Tiefes Fundament für Orchestersätze.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-solo-contrabass.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-solo-contrabass.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-solo-contrabass/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 28 bis 64 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke, wählt außerdem die Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,3 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 28 bis 64 (E1 bis E4).

## Aufnahme und Aufbereitung

Quelle: `Strings/Solo Contrabass/SusVib/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Töne eines einzelnen Kontrabasses, mit dem Bogen gestrichen, mit Vibrato, in zwei Lautstärken (v1 und v3).

Stützpunkte: F#1, A#1, D2, F#2, A2, C#3, E3, G#3, B3. Je Stützpunkt 2 Velocity-Stufen. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Der Ordner SusNV enthält dieselben Töne ohne Vibrato, er ist nicht eingebaut.

Umfang: 18 Zonen, 2,7 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-solo-contrabass   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
