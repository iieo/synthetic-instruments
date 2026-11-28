# Klarinette (aufgenommen)

Eine aufgenommene B-Klarinette mit langen, gehaltenen Tönen in zwei Lautstärken.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-clarinet.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-clarinet.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-clarinet/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 50 bis 91 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke, wählt außerdem die Velocity-Stufe |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,12 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 50 bis 91 (D3 bis G6).

## Aufnahme und Aufbereitung

Quelle: `Woodwinds/Clarinet/susLong/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Lang gehaltene Klarinettentöne in zwei Lautstärken (v1 und v3), jeweils der erste Round Robin (`_rr1_sum`).

Stützpunkte: D3, F3, A#3, D4, F4, A#4, D5, F5, A#5, D6, F6. Je Stützpunkt 2 Velocity-Stufen. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Jede Zone ist 2,2 s lang. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die oberste Aufnahme ist als F#6 benannt, klingt aber einen Halbton tiefer. Die Aufbereitung ordnet sie deshalb als F6 ein.

Umfang: 22 Zonen, 4,3 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-clarinet   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
