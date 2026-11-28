# Poly-Synth-Bass

Ein Sägezahn-Bass von einem analogen Polysynthesizer der frühen Achtziger, kurz und mit offenem Filter.

Die Aufnahmen hat das Projekt publicsamples an einem Roland Juno-6 gemacht, einem analogen Polysynthesizer von 1982. Roland und Juno sind Marken der Roland Corporation, es besteht keine Verbindung zu ihr.

```js
import { render, meta } from './instruments/poly-saw-bass.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang C1 bis Cis3 (MIDI 24 bis 49). Stützpunkte: C1, E1, Gis1, C2, E2, Gis2. Dazwischen wird umgestimmt.
Der Ton endet mit `duration` und einer kurzen Ausblende, spätestens wenn die Aufnahme aufhört.

Quelle ist der Patch „Saw Bass split“ der Bibliothek. Die Dateien klingen eine Oktave tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein. Ab der Note 60 im Dateinamen liegt in diesem Patch ein zweiter, eine Quarte tieferer Klang. Diese Dateien sind weggelassen, deshalb reicht der Umfang nur bis Cis3.

## Herkunft und Lizenz

- Bibliothek: publicsamples Roland-Juno-6 (https://github.com/publicsamples/Roland-Juno-6)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 0,50 MB in `samples/poly-saw-bass/`, Zonenkarte in `instruments/sampled/maps/poly-saw-bass.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs poly-saw-bass`
