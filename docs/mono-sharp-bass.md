# Mono-Synth-Bass

Ein scharfer, knurrender Bass von einem kleinen analogen Monosynthesizer.

Die Aufnahmen hat das Projekt publicsamples an einem Arturia MicroBrute gemacht, einem kleinen analogen Monosynthesizer. Arturia und MicroBrute sind Marken von Arturia, es besteht keine Verbindung zu Arturia.

```js
import { render, meta } from './instruments/mono-sharp-bass.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang C1 bis E4 (MIDI 24 bis 64). Stützpunkte: C1, E1, Gis1, C2, E2, Gis2, C3, E3, Gis3, C4, E4. Dazwischen wird umgestimmt.
Der Ton endet mit `duration` und einer kurzen Ausblende, spätestens wenn die Aufnahme aufhört.

Quelle ist der Patch „Sharp Bass“ der Bibliothek. Die Dateien klingen eine Oktave tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein.

## Herkunft und Lizenz

- Bibliothek: publicsamples Arturia-Microbrute (https://github.com/publicsamples/Arturia-Microbrute)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 1,55 MB in `samples/mono-sharp-bass/`, Zonenkarte in `instruments/sampled/maps/mono-sharp-bass.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs mono-sharp-bass`
