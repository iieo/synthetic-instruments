# Solo-Violine

Eine einzelne aufgenommene Violine, kräftig gestrichen mit Vibrato. Für Melodien, die eine einzelne Stimme tragen soll.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-solo-violin.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-solo-violin.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-solo-violin/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 55 bis 101 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,25 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 55 bis 101 (G3 bis F7).

## Aufnahme und Aufbereitung

Quelle: `Strings/Solo Violin/Arco Vib/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Töne einer einzelnen Violine mit Vibrato, forte gespielt.

Stützpunkte: G3, C4, E4, G4, C5, E5, G5, C6, E6, G6, C7. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die Bibliothek hat für jeden Ton eine leise (p) und eine laute (f) Aufnahme. Enthalten ist nur f mit 2,8 s je Zone, weil kürzere Zonen beim Solo-Vibrato hörbar schlechtere Schleifen ergaben. Ab etwa G5 ist die Schleife nicht ganz deckungsgleich (Korrelation 0,64 bis 0,75), die Überblendung von 0,12 s glättet das.

Umfang: 11 Zonen, 2,6 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-solo-violin   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
