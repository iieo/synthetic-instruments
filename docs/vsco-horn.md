# Waldhorn

Ein aufgenommenes Horn in F, gehaltene Töne. Weich im Piano, strahlend im Forte.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-horn.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-horn.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-horn/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 34 bis 77 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke, wählt außerdem die Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,2 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 34 bis 77 (A#1 bis F5).

## Aufnahme und Aufbereitung

Quelle: `Brass/F Horn/sus/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Horntöne in zwei Lautstärken (v1 und v3).

Stützpunkte: A1, C2, D#2, G2, A#2, D3, F3, A3, C4, D5, F5. C2 bis C4 haben 2 Velocity-Stufen. A1, D5 und F5 gibt es nur in der leisen Stufe v1, dort wählt `velocity` nur die Lautstärke. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

Zwischen C4 und D5 liegt kein Stützpunkt. Töne in dieser Lücke werden bis zu sieben Halbtöne weit umgerechnet und klingen dadurch weniger natürlich als die übrigen.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Jede Zone ist 2,2 s lang. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Umfang: 19 Zonen, 3,7 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-horn   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
