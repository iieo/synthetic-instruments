# Körperpercussion

`instruments/body-percussion.mjs` spielt Körperpercussion: Klänge, die nur mit dem eigenen Körper entstehen.

```js
import { render, meta } from './instruments/body-percussion.mjs';
// meta.voices: ["bodyStomp","bodyHeel","bodyBelly","bodyChest","bodyHead","bodyCheek","bodySnap","bodyPinky","bodyFingerClap","bodyClap"]
const hit = render({ voice: 'bodyStomp', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `bodyStomp` | Stampfen | 2 | 2 |
| `bodyHeel` | Ferse | 2 | 2 |
| `bodyBelly` | Bauch seitlich | 2 | 2 |
| `bodyChest` | Brust | 2 | 2 |
| `bodyHead` | Kopf | 2 | 2 |
| `bodyCheek` | Wange | 1 | 2 |
| `bodySnap` | Fingerschnipsen | 1 | 2 |
| `bodyPinky` | Schnipsen klein | 1 | 2 |
| `bodyFingerClap` | Fingerklatschen | 2 | 2 |
| `bodyClap` | Klatschen | 2 | 2 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Aufgenommen in Stereo mit vier bis sechs Varianten und teils zwei Lautstärken. Grundlage ist `Programs/body.sfz`. Ausgewählt sind Stampfen, Ferse, Bauch, Brust, Kopf, Wange, zwei Arten Fingerschnipsen, Fingerklatschen und Klatschen, jeweils die Aufnahme der linken Seite.

## Aufbereitung

10 Pads mit zusammen 34 Stereo-Samples (3,0 MB). Pads mit zwei Lautstärken haben zwei Stufen, alle haben zwei Anschläge im Wechsel.

Die Zonenkarte steht in `instruments/sampled/maps/body-percussion.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs body-percussion`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Body Percussion von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/body_percussion. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/body-percussion/README.md`.
