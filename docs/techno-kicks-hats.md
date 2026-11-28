# Techno-Kicks und Hats

Sechs verschiedene Kicks von hart und kurz bis 808-artig, zwei Snares und vier Hi-Hats. Einzelaufnahmen aus der Sample-Sammlung von Sonic Pi.

Die Dateien stammen aus der Sample-Sammlung von Sonic Pi (etc/samples). Laut der README dort kommen sie von Freesound und stehen unter CC0. Verwendet sind nur Dateien, die diese README mit ihrer Quelle aufführt.

```js
import { render, meta } from './instruments/techno-kicks-hats.mjs';
const hit = await render({ voice: 'kick', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `kick` | Kick | `bd_tek.flac` |
| `kickHaus` | Kick Haus | `bd_haus.flac` |
| `kickKlub` | Kick Klub | `bd_klub.flac` |
| `kick808` | Kick 808 | `bd_808.flac` |
| `kickZum` | Kick Zum | `bd_zum.flac` |
| `kickFat` | Kick Fat | `bd_fat.flac` |
| `snare` | Snare | `sn_zome.flac` |
| `snareDub` | Snare Dub | `sn_dub.flac` |
| `hihatClosed` | Hi-Hat zu | `hat_tap.flac` |
| `hatRaw` | Hi-Hat roh | `hat_raw.flac` |
| `hatNoise` | Hi-Hat Rauschen | `hat_noiz.flac` |
| `hatMetal` | Hi-Hat metallisch | `hat_metal.flac` |

## Herkunft und Lizenz

- Bibliothek: Sonic Pi Samples (etc/samples) (https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples)
- Urheber: Sonic Pi (Sam Aaron und Mitwirkende), Aufnahmen von Freesound-Nutzern
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 0,33 MB in `samples/techno-kicks-hats/`, Zonenkarte in `instruments/sampled/maps/techno-kicks-hats.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs techno-kicks-hats`
