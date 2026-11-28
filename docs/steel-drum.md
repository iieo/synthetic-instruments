# Steel Drum (aufgenommen)

`instruments/steel-drum.mjs` spielt eine aufgenommene Steel Drum in C. Die synthetische Steel Pan ist `steelpan`.

```js
import { render, meta } from './instruments/steel-drum.mjs';
// meta.range: [55,86]
const note = render({ midi: 71, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Eine handgefertigte Steel Drum aus Trinidad, von Hopetown Music um 2005 verkauft, 2021 von jlearman in Mid-Side-Stereo aufgenommen. 24 Töne von C4 bis H5 in fünf Lautstärken. Grundlage ist `jSteelDrum-noxfade.sfz`.

## Aufbereitung

8 Stützpunkte von C4 bis A5, zwei Velocity-Stufen, zusammen 16 Mono-Samples (2,2 MB). Spielbar von G3 bis D6; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,4 s. Die Stufen sind die zweite und die vierte Lautstärke. Die Länge ist auf 1,8 s begrenzt.

Die Zonenkarte steht in `instruments/sampled/maps/steel-drum.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs steel-drum`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

jSteelDrum von jlearman, https://github.com/jlearman/jSteelDrum2. Lizenz: The Unlicense (Unlicense). Details und Quelldateien in `samples/steel-drum/README.md`.
