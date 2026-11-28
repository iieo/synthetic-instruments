# Pfeifenorgel (aufgenommen)

Eine aufgenommene Pfeifenorgel, drittes Manual mit leiser Registrierung. Hält jeden Ton, solange die Taste gedrückt ist.

Aufgenommenes Instrument aus VS Chamber Orchestra 2: Community Edition von Versilian Studios (Sam Gossner, Simon Dalzell), Lizenz CC0-1.0. Der Code spielt die Samples nur ab und rechnet sie auf die gewünschte Tonhöhe um, er synthetisiert nichts.

Dateien:

- `instruments/vsco-organ.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/vsco-organ.mjs`: Zonenkarte (erzeugt)
- `samples/vsco-organ/`: aufbereitete Samples mit README und LICENSE (erzeugt)
- `scripts/sample-defs/vsco2.mjs`: Auswahl der Samples, `ui/libraries/vsco2.mjs`: Katalogeintrag und Bibliothek

Wiedergabe und Zonenwahl kommen aus `instruments/sampled/core.mjs`.

## Aufruf

```js
render({ midi, velocity, duration, seed })
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 36 bis 96 | 60 | Tonhöhe, wird gerundet und auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Lautstärke |
| `duration` | 0,01 bis 30 s | 1 | Dauer bis zum Loslassen, danach klingt der Ton in 0,25 s aus |
| `seed` | beliebige Zahl | 1 | ohne Wirkung, für die einheitliche Schnittstelle |

Gehaltene Töne laufen in einer überblendeten Schleife, solange `duration` es verlangt.

`meta.range` ist 36 bis 96 (C2 bis C7).

## Aufnahme und Aufbereitung

Quelle: `Keys/Organ/Quiet/` im Repository [sgossner/VSCO-2-CE](https://github.com/sgossner/VSCO-2-CE). Eine Pfeifenorgel, aufgenommen von Simon Dalzell (Ivy Audio), drittes Manual mit leiser Registrierung, jeder dritte Halbton.

Stützpunkte: C2, D#2, F#2, A2, C3, D#3, F#3, A3, C4, D#4, F#4, A4, C5, D#5, F#5, A5, C6, D#6, F#6, A6, C7. Eine Velocity-Stufe. Jeder Ton wird vom nächsten Stützpunkt aus umgerechnet.

`scripts/build-samples.mjs` schneidet den Einschwung frei, misst die Tonhöhe jeder Aufnahme und speichert die Abweichung in Cent in der Zonenkarte, gleicht den Pegel an und setzt eine überblendete Schleife in den gleichmäßigen Teil des Tons. Gespeichert wird in Mono, 16 Bit, 44,1 kHz.

Die Dateien heißen NT5_Man3Quiet_<n>_rr1.wav, n = 122 ist C2, also Taste n minus 86. Der Ordner Loud enthält das Manual mit vollem Werk. Dort wechselt die erkannte Grundtonhöhe zwischen den Tönen um eine Oktave, und die Schleifen passten schlecht (Korrelation 0,43 bis 0,78). Deshalb ist die leise Registrierung eingebaut. Das Pedal ist nicht enthalten.

Umfang: 21 Zonen, 2,6 MB.

## Herkunft und Lizenz

Die LICENSE-Datei des Repositorys ist CC0-1.0, die Aufnahmen dürfen also ohne Bedingungen genutzt und bearbeitet werden. Die Readme.txt bittet zusätzlich darum, die Samples nicht direkt als Samples zu verkaufen, und um Nennung von Versilian Studios. Die Angaben stehen auch in `samples/SOURCES.md` und `THIRD_PARTY_NOTICES.md`.

```sh
node scripts/build-samples.mjs vsco-organ   # neu aufbereiten
node scripts/test-sampled.mjs            # Pegel und Tonhöhe prüfen
```
