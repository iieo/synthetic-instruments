# Altsaxophon (Weresax)

`instruments/weresax.mjs` spielt das Altsaxophon aus Weresax, mit gehaltenen Tönen in zwei Lautstärken.

```js
import { render, meta } from './instruments/weresax.mjs';
// meta.range: [49,81]
const note = render({ midi: 65, velocity: 0.8, duration: 1.5 });
```

## Aufnahme

Gehaltene Töne aus `Samples/alto/` (Dateien `*_p_rr1_cnd` und `*_f_rr1_cnd`), jeweils der erste Round Robin. Die Auswahl geht nach den Dateinamen, nicht über eine SFZ-Datei.

## Aufbereitung

8 Stützpunkte von C#3 bis F5 im Abstand großer Terzen, zwei Velocity-Stufen, zusammen 16 Mono-Samples (3,1 MB). Spielbar von C#3 bis A5; dazwischen werden die Stützpunkte umgestimmt. Jeder Ton ist auf 2,2 s gekürzt, hat eine überblendete Schleife und steht, solange die Note läuft, beim Loslassen klingt er in 0,12 s aus. Die Stufen sind p und f.

Die Zonenkarte steht in `instruments/sampled/maps/weresax.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs weresax`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Weresax von Karoryfer Lecolds, https://github.com/sfzinstruments/karoryfer.weresax. Lizenz: CC0 1.0 Universal (CC0-1.0), Copyright 2015, 2018 Karoryfer Lecolds. Details und Quelldateien in `samples/weresax/README.md`.
