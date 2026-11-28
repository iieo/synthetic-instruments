# Mono-Synth-Lead weich

Ein weicher, lebendiger Lead von einem semimodularen analogen Monosynthesizer. Der Ton steht, solange die Taste gehalten wird.

Die Aufnahmen hat das Projekt publicsamples an einem MFB Kraftzwerg gemacht, einem semimodularen analogen Monosynthesizer aus Berlin. MFB und Kraftzwerg sind Marken ihres Inhabers, es besteht keine Verbindung zu ihm.

```js
import { render, meta } from './instruments/mono-organic-lead.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang G2 bis D6 (MIDI 43 bis 86). Stützpunkte: G2, H2, Dis3, G3, H3, Dis4, G4, H4, Dis5, G5, H5. Dazwischen wird umgestimmt.
Gehaltene Noten laufen über eine überblendete Schleife weiter, solange `duration` reicht.

Quelle ist der Patch „Organic Lead“ der Bibliothek. Die Dateien klingen eine Quarte tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein.

## Herkunft und Lizenz

- Bibliothek: publicsamples MFB-Kraftzwerg (https://github.com/publicsamples/MFB-Kraftzwerg)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 2,42 MB in `samples/mono-organic-lead/`, Zonenkarte in `instruments/sampled/maps/mono-organic-lead.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs mono-organic-lead`
