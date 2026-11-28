# Posaune (aufgenommen)

Eine aufgenommene Tenorposaune mit gehaltenen Tönen in zwei Lautstärken.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-trombone.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-trombone.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-trombone/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 40 bis 68 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke, wählt außerdem die Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,15 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 40 bis 68 (E2 bis G#4).

## Aufnahme und Aufbereitung

Quelle: `Brass/Tenor Trombone/sus/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Posaunentöne in zwei Lautstärken. Die leise Stufe ist v2, die laute v1.

Stützpunkte: A#1, C#2, F2, A#2, D3, F3, C4, D#4. Je Stützpunkt 2 Velocity-Stufen. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

Der spielbare Bereich beginnt bei E2. Für diese Note liegt F2 am nächsten, die beiden tiefsten Stützpunkte A#1 und C#2 kommen deshalb nicht zum Klingen. Oben endet der Umfang fünf Halbtöne über D#4, obwohl die Definition bis 74 reicht. Zwischen F3 und C4 fehlt ein Stützpunkt, dort wird bis zu drei Halbtöne weit umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Jede Zone ist 2,2 s lang. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Umfang: 16 Zonen, 3,1 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-trombone   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
