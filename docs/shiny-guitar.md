# Archtop-Gitarre (Shinyguitar)

`instruments/shiny-guitar.mjs` spielt Shinyguitar, eine Archtop-Gitarre mit Stahlsaiten, mit dem Plektrum gespielt.

```js
import { render, meta } from './instruments/shiny-guitar.mjs';
// meta.range: [40,84]
const note = render({ midi: 55, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Einzeltöne aus `Samples/acoustic/`, die Stufen vl2 und vl4, jeweils der erste Round Robin. Die Auswahl geht nach den Dateinamen, nicht über eine SFZ-Datei.

## Aufbereitung

16 Stützpunkte von C#2 bis C6, zwei Velocity-Stufen, zusammen 32 Mono-Samples (7,4 MB). Spielbar von E2 bis C6; dazwischen werden die Stützpunkte umgestimmt. E2 ist selbst ein Stützpunkt, der tiefere C#2 kommt deshalb nicht zum Klingen. Unter C4 sind die Samples auf 3 s begrenzt, darüber auf 2,4 s. Die Töne klingen frei aus, beim Loslassen in 0,15 s. Die Stufen sind vl2 und vl4.

Die Zonenkarte steht in `instruments/sampled/maps/shiny-guitar.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs shiny-guitar`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Shinyguitar von Karoryfer Lecolds (D. Smolken), https://github.com/sfzinstruments/karoryfer.shinyguitar. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2015, 2018 Karoryfer Lecolds. Details und Quelldateien in `samples/shiny-guitar/README.md`.
