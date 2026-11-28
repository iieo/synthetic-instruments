# Poly-Synth-Fläche

Eine offene, warme Fläche von einem analogen Polysynthesizer. Der Ton steht, solange die Taste gehalten wird.

Die Aufnahmen hat das Projekt publicsamples an einem Roland Juno-6 gemacht, einem analogen Polysynthesizer von 1982. Roland und Juno sind Marken der Roland Corporation, es besteht keine Verbindung zu ihr.

```js
import { render, meta } from './instruments/poly-pad.mjs';
const note = await render({ midi: 48, velocity: 0.9, duration: 1 }); // Float32Array, mono, 48 kHz
```

Umfang C2 bis D6 (MIDI 36 bis 86). Stützpunkte: C2, F2, B2, Dis3, Gis3, Cis4, Fis4, H4, E5, A5. Dazwischen wird umgestimmt.
Gehaltene Noten laufen über eine überblendete Schleife weiter, solange `duration` reicht.

Quelle ist der Patch „Open Pad“ der Bibliothek. Die Dateien klingen eine Oktave tiefer, als ihr Name angibt. Die Zonenkarte ordnet sie nach dem gemessenen Ton ein.

## Herkunft und Lizenz

- Bibliothek: publicsamples Roland-Juno-6 (https://github.com/publicsamples/Roland-Juno-6)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 2,20 MB in `samples/poly-pad/`, Zonenkarte in `instruments/sampled/maps/poly-pad.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs poly-pad`
