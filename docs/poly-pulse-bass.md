# Poly-Synth-Pulsbass

Ein Pulswellen-Bass von einem analogen Polysynthesizer der frühen Achtziger, in zwei Anschlagstärken aufgenommen. Leise gespielt klingt er dunkler.

Die Aufnahmen hat das Projekt publicsamples an einem Roland Juno-6 gemacht, einem analogen Polysynthesizer von 1982. Roland und Juno sind Marken der Roland Corporation, es besteht keine Verbindung zu ihr.

```js
import { render, meta } from './instruments/poly-pulse-bass.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang C1 bis E4 (MIDI 24 bis 64). Stützpunkte: C1, E1, Gis1, C2, E2, Gis2, C3, E3, Gis3, C4, E4, je 2 Anschlagstärken. Dazwischen wird umgestimmt.
Der Ton endet mit `duration` und einer kurzen Ausblende, spätestens wenn die Aufnahme aufhört.

Quelle ist der Patch „Pulse Bass“ der Bibliothek. Die Dateien klingen eine Oktave tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein.

## Herkunft und Lizenz

- Bibliothek: publicsamples Roland-Juno-6 (https://github.com/publicsamples/Roland-Juno-6)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 2,34 MB in `samples/poly-pulse-bass/`, Zonenkarte in `instruments/sampled/maps/poly-pulse-bass.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs poly-pulse-bass`
