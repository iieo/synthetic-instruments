# Techno-FX

Effekte für Übergänge: zwei Riser, ein Downlifter, eine Atmosphäre in D, Timewarp, ein Schwarm aus Synthesizerstimmen und zwei Laser.

Die Effekte stammen aus dem OMI Sample Pack Vol. 1 der Yale Open Music Initiative, entstanden 2022 in einem Workshop unter Leitung von Kaloyan Kolev. Lange Effekte sind auf sechs bis sieben Sekunden gekürzt.

```js
import { render, meta } from './instruments/techno-fx.mjs';
const hit = await render({ voice: 'riser', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `riser` | Riser | `OMI_fx_riser.wav` |
| `riser2` | Riser 2 | `OMI_fx_riser_3.wav` |
| `downlifter` | Downlifter | `OMI_fx_downlifter_melodic.wav` |
| `atmos` | Atmosphäre | `OMI_fx_atmos_outer_rim_D.wav` |
| `timewarp` | Timewarp | `OMI_fx_timewarp.wav` |
| `swarm` | Schwarm | `OMI_fx_swarm.wav` |
| `laser` | Laser | `OMI_fx_laser.wav` |
| `laserBlast` | Laserschuss | `OMI_fx_laser_blast.wav` |

## Herkunft und Lizenz

- Bibliothek: OMI Sample Pack Vol. 1 (https://github.com/Yale-OMI/sample-pack-vol-1)
- Urheber: Yale Open Music Initiative (Workshop unter Leitung von Kaloyan Kolev)
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 2,76 MB in `samples/techno-fx/`, Zonenkarte in `instruments/sampled/maps/techno-fx.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs techno-fx`
