# Leier (Cithara barbarica)

`instruments/cithara.mjs` spielt eine Cithara barbarica, eine mittelalterliche Leier mit zehn Metallsaiten.

```js
import { render, meta } from './instruments/cithara.mjs';
// meta.range: [59,85]
const note = render({ midi: 72, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Stimmung E Fis Gis H Cis Dis E Fis Gis H. Aufgenommen sind Fingerkuppe und Nagel, jeweils offen und abgedämpft, dazu Anschläge nahe den Wirbeln. Verwendet werden die offenen Fingerkuppen-Anschläge (`Samples/finger`), jeweils die erste Variante.

## Aufbereitung

9 Stützpunkte von E4 bis G#5, eine Velocity-Stufe, zusammen 9 Mono-Samples (1,7 MB). Spielbar von B3 bis C#6; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,5 s. Neun Saiten sind Stützpunkte, die übrigen Töne werden aus der nächsten Saite umgestimmt. Das Sample der höchsten Saite (H5) klingt etwa einen Ganzton zu tief und ist nicht dabei, darüber spielt Gis5.

Die Zonenkarte steht in `instruments/sampled/maps/cithara.mjs`, die Auswahl der Samples in `scripts/sample-defs/sfz-misc.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs cithara`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Cithara Barbarica von sfzinstruments (eingestellt von D. Smolken), https://github.com/sfzinstruments/cithara-barbarica. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/cithara/README.md`.
