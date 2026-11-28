# Flügel (Osiris)

`instruments/osiris-piano.mjs` spielt einen aufgenommenen Konzertflügel aus der Osiris-Bibliothek von Versilian Studios und Karoryfer Samples.

```js
import { render, meta } from './instruments/osiris-piano.mjs';
// meta.range: [21,105]
const note = render({ midi: 63, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Etwa jede zweite Taste wurde in zwei Anschlagstärken aufgenommen, mit drei Mikrofonen (A, B und C) und ohne Pedal. Benutzt wird die rauschreduzierte Fassung aus dem Programm `Programs/01-natural.sfz`. Die drei Mikrofone sind wie im Originalprogramm zu gleichen Teilen gemischt.

## Aufbereitung

18 Stützpunkte von A0 bis G7, eine Velocity-Stufe, zusammen 18 Mono-Samples (4,5 MB). Spielbar von A0 bis A7; dazwischen werden die Stützpunkte umgestimmt. Die Töne klingen frei aus, beim Loslassen in 0,35 s. Nur die laute Anschlagstufe ist dabei, leise Töne entstehen durch die Lautstärke der Engine. Die Länge ist nach Lage begrenzt (4 s im Bass, 1,5 s im Diskant). B7 und C8 der Bibliothek klingen wegen der gestreckten Stimmung im Diskant 40 bis 50 Cent zu hoch. Deshalb ist G7 der oberste Stützpunkt und das Instrument endet bei A7.

Die Zonenkarte steht in `instruments/sampled/maps/osiris-piano.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs osiris-piano`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Osiris Piano von Versilian Studios und Karoryfer Samples, https://github.com/sfzinstruments/Osiris_Piano. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/osiris-piano/README.md`.
