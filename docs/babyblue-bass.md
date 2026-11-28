# E-Bass mit Plektrum (Babyblue)

`instruments/babyblue-bass.mjs` spielt den blauen Bass aus Black And Blue Basses: einen fünfsaitigen Bass in Thunderbird-Form, mit dem Plektrum gespielt.

```js
import { render, meta } from './instruments/babyblue-bass.mjs';
// meta.range: [23,67]
const note = render({ midi: 45, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Karoryfers Beitrag zur KVR Developer Challenge 2023. Der blaue Bass ist aus Einzelteilen gebaut und über den Stegtonabnehmer aufgenommen. Zwei Lautstärken (f und ff) mit acht Varianten. Grundlage ist `Programs/03-babyblue_all.sfz`, nur die regulären Töne aus `Samples/babyblue/reg`. Der schwarze Bass derselben Bibliothek (mit den Fingern gespielt) ist nicht dabei, weil er dem Swagbass zu ähnlich ist.

## Aufbereitung

14 Stützpunkte von B0 bis D4, zwei Velocity-Stufen, zusammen 28 Mono-Samples (2,6 MB). Spielbar von B0 bis G4; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,12 s. Die Benennung liegt eine Oktave zu hoch und wird korrigiert.

Die Zonenkarte steht in `instruments/sampled/maps/babyblue-bass.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs babyblue-bass`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Black And Blue Basses von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.black-and-blue-basses. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/babyblue-bass/README.md`.
