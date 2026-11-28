# Mono-Synth-Bass rund

Ein runder, voller Bass von einem semimodularen analogen Monosynthesizer.

Die Aufnahmen hat das Projekt publicsamples an einem MFB Kraftzwerg gemacht, einem semimodularen analogen Monosynthesizer aus Berlin. MFB und Kraftzwerg sind Marken ihres Inhabers, es besteht keine Verbindung zu ihm.

```js
import { render, meta } from './instruments/mono-boo-bass.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang C1 bis E4 (MIDI 24 bis 64). Stützpunkte: C1, E1, Gis1, C2, E2, Gis2, C3, E3, Gis3, C4, E4. Dazwischen wird umgestimmt.
Der Ton endet mit `duration` und einer kurzen Ausblende, spätestens wenn die Aufnahme aufhört.

Quelle ist der Patch „Boo Bass“ der Bibliothek. Die Dateien klingen 17 Halbtöne tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein.

## Herkunft und Lizenz

- Bibliothek: publicsamples MFB-Kraftzwerg (https://github.com/publicsamples/MFB-Kraftzwerg)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 1,75 MB in `samples/mono-boo-bass/`, Zonenkarte in `instruments/sampled/maps/mono-boo-bass.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs mono-boo-bass`
