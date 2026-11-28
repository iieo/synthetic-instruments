# Xylophon (aufgenommen)

Ein aufgenommenes Xylophon, mit mittelharten Schlägeln laut angeschlagen. Kurzer, heller Holzklang.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-xylophone.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-xylophone.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-xylophone/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 65 bis 108 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Jeder Ton klingt vollständig aus, `duration` wird nicht ausgewertet.

`meta.range` ist 65 bis 108 (F4 bis C8).

## Aufnahme und Aufbereitung

Quelle: `Percussion/Xylo/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Ein Xylophon mit mittelharten Schlägeln, fortissimo, eine Lautstärke.

Stützpunkte: G4, C5, G5, C6, G6, C7, G7, C8. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und kürzt den Ausklang, wo er 60 dB unter die Spitze fällt. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Acht Töne im Abstand von Quarte und Quinte, G4 bis C8.

Umfang: 8 Zonen, 0,5 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-xylophone   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
