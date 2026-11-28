# Klavier (Upright VSCO)

Ein aufgenommenes Pianino, jeder vierte Halbton gesampelt. Schlanker und heller im Klang als ein Flügel.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-upright-piano.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-upright-piano.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-upright-piano/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 21 bis 105 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,35 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Der Ton klingt natürlich aus und wird bei `duration` mit der Release-Zeit abgedämpft.

`meta.range` ist 21 bis 105 (A0 bis A7).

## Aufnahme und Aufbereitung

Quelle: `Keys/Upright Piano/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Ein Pianino, aufgenommen von Simon Dalzell (Ivy Audio). Jeder vierte Halbton, mittlere Lautstärke (dyn2 von drei).

Stützpunkte: A0, C#1, F1, A1, C#2, F2, A2, C#3, F3, A3, C#4, F4, A4, C#5, F5, A5, C#6, F6, A6, C#7, F7. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und kürzt den Ausklang, wo er 60 dB unter die Spitze fällt. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die Dateien heißen Player_dyn<Stufe>_rr1_<n>.wav, laut MappingChart.txt spielt Datei n die Taste 21 + 2n. Vorhanden sind nur gerade n, also Abstände von vier Halbtönen. Die beiden obersten Dateien (A7 und C8) sind 40 bis 60 Cent zu hoch gestimmt und fehlen deshalb, F7 reicht bis A7. Zwei Lautstärken hätten das Instrument auf etwa 6 MB gebracht, deshalb ist nur dyn2 enthalten. Die Ausklänge sind auf 3 s im Bass, 2,4 s in der Mitte, 1,8 s in der oberen Mitte und 1,2 s im Diskant gekürzt und blenden aus.

Umfang: 21 Zonen, 4,0 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-upright-piano   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
