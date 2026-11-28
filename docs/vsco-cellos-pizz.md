# Celli pizzicato

Eine Cellogruppe zupft die Saiten. Runde, kurze Basstöne, etwa für Walking-Linien im Orchester.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-cellos-pizz.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-cellos-pizz.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-cellos-pizz/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 77 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke, wählt außerdem die Velocity-Stufe |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Jeder Ton klingt vollständig aus, `duration` wird nicht ausgewertet.

`meta.range` ist 36 bis 77 (C2 bis F5).

## Aufnahme und Aufbereitung

Quelle: `Strings/Cello Section/pizzT/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Gezupfte Töne einer Cellogruppe in zwei Lautstärken.

Stützpunkte: C2, E2, G2, B2, D3, F3, A3, C4, E4, G4, B4, D5, F5. Je Stützpunkt 2 Velocity-Stufen. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und kürzt den Ausklang, wo er 60 dB unter die Spitze fällt. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Umfang: 26 Zonen, 2,7 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-cellos-pizz   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
