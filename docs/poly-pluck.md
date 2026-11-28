# Poly-Synth-Pluck

Ein kurzer Pluck mit Pulsbreitenmodulation von einem analogen Polysynthesizer, gut für Arpeggios.

Die Aufnahmen hat das Projekt publicsamples an einem Roland Juno-6 gemacht, einem analogen Polysynthesizer von 1982. Roland und Juno sind Marken der Roland Corporation, es besteht keine Verbindung zu ihr.

```js
import { render, meta } from './instruments/poly-pluck.mjs';
const note = await render({ midi: 60, velocity: 0.9 }); // Float32Array, mono, 48 kHz
```

Umfang E2 bis Fis6 (MIDI 40 bis 90). Stützpunkte: E2, Gis2, C3, E3, Gis3, C4, E4, Gis4, C5, E5, Gis5, C6, E6. Dazwischen wird umgestimmt.
Jeder Ton klingt frei aus, `duration` wird nicht gebraucht.

Quelle ist der Patch „PW Pluck“ der Bibliothek.

## Herkunft und Lizenz

- Bibliothek: publicsamples Roland-Juno-6 (https://github.com/publicsamples/Roland-Juno-6)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 1,55 MB in `samples/poly-pluck/`, Zonenkarte in `instruments/sampled/maps/poly-pluck.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs poly-pluck`
