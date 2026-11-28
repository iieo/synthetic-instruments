# Mono-Synth-Lead

Ein kurzer Sägezahn-Lead von einem kleinen analogen Monosynthesizer, in zwei Anschlagstärken. Fester gespielt öffnet das Filter weiter.

Die Aufnahmen hat das Projekt publicsamples an einem Arturia MicroBrute gemacht, einem kleinen analogen Monosynthesizer. Arturia und MicroBrute sind Marken von Arturia, es besteht keine Verbindung zu Arturia.

```js
import { render, meta } from './instruments/mono-saw-lead.mjs';
const note = await render({ midi: 60, velocity: 0.9 }); // Float32Array, mono, 48 kHz
```

Umfang C2 bis F4 (MIDI 36 bis 65). Stützpunkte: C2, E2, Gis2, C3, E3, Gis3, C4, je 2 Anschlagstärken. Dazwischen wird umgestimmt.
Jeder Ton klingt frei aus, `duration` wird nicht gebraucht.

Quelle ist der Patch „Dynamic Saw“ der Bibliothek. Der Patch hat je Note mehrere Aufnahmen ohne Angabe der Anschlagstärke. Verwendet sind je Stützpunkt die leiseste und die lauteste.

## Herkunft und Lizenz

- Bibliothek: publicsamples Arturia-Microbrute (https://github.com/publicsamples/Arturia-Microbrute)
- Urheber: publicsamples
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 0,79 MB in `samples/mono-saw-lead/`, Zonenkarte in `instruments/sampled/maps/mono-saw-lead.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs mono-saw-lead`
