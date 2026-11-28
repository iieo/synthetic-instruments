# Bratschen (Ensemble)

Eine aufgenommene Bratschengruppe, gestrichen mit Vibrato. Füllt die Mittellage zwischen Violinen und Celli.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-violas.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-violas.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-violas/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 48 bis 86 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,3 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 48 bis 86 (C3 bis D6).

## Aufnahme und Aufbereitung

Quelle: `Strings/Viola Section/susvib/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gehaltene Töne einer Bratschengruppe mit Vibrato, mittlere Lautstärke (Stufe v2 von zwei).

Stützpunkte: C3, E3, G3, B3, D4, F4, A4, C5, E5, G5, B5, D6. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die Aufnahme hat zwei Lautstärken. Hier ist nur die lautere enthalten, damit jede Zone 2,6 s lang sein kann und das Instrument unter 3 MB bleibt. Leise Töne entstehen über die Lautstärke. Wegen des Ensemble-Vibratos passt keine Schleife ganz genau (Korrelation 0,56 bis 0,78), die Überblendung von 0,12 s glättet den Übergang. Kürzere Zonen mit zwei Lautstärken ergaben schlechtere Schleifen.

Umfang: 12 Zonen, 2,6 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-violas   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
