# Erhu (aufgenommen)

`instruments/rec-erhu.mjs` spielt eine aufgenommene Erhu, eine günstige zweisaitige Kniegeige aus dem Versandhandel. Die synthetische Erhu ist `erhu`.

```js
import { render, meta } from './instruments/rec-erhu.mjs';
// meta.range: [62,85]
const note = render({ midi: 74, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Gespielt von jemandem, der eigentlich Geige spielt, nah in Stereo mikrofoniert. Es gibt lange und kurze Töne und Sul tasto. Verwendet werden die langen Töne (`Samples/sus`), jeweils die erste Variante.

## Aufbereitung

7 Stützpunkte von D4 bis G#5, eine Velocity-Stufe, zusammen 7 Mono-Samples (1,1 MB). Spielbar von D4 bis C#6; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,15 s aus. Die Bibliothek benennt die Töne eine Oktave zu hoch, das wird korrigiert. Die Erhu spielt mit Vibrato, die Schleife liegt im ruhigen Teil nach dem Ansatz. Beim lautesten hohen Ton (Gis5) ist die Überblendung hörbar.

Die Zonenkarte steht in `instruments/sampled/maps/rec-erhu.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs rec-erhu`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Aliexpress Erhu von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/aliexpress-erhu. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/rec-erhu/README.md`.
