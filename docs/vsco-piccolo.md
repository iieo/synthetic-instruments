# Piccoloflöte (aufgenommen)

Eine aufgenommene Piccoloflöte mit gehaltenen Tönen, eine Oktave über der Querflöte. Wenige Stützpunkte, deshalb am besten für helle Einzeltöne.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-piccolo.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-piccolo.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-piccolo/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 74 bis 108 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,12 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 74 bis 108 (D5 bis C8).

## Aufnahme und Aufbereitung

Quelle: `Woodwinds/Piccolo/Sus/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Töne einer Piccoloflöte, eine Lautstärke.

Stützpunkte: G5, C6, G6, C7, G7. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die Bibliothek hat nur fünf Töne im Abstand von Quarte und Quinte (G5, C6, G6, C7, G7). Zwischen den Stützpunkten wird um bis zu dreieinhalb Halbtöne umgerechnet, oberhalb von G7 bis C8 um bis zu fünf. Das verschiebt die Klangfarbe etwas.

Umfang: 5 Zonen, 0,9 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-piccolo   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
