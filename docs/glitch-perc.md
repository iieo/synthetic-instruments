# Glitch-Percussion

Kurze elektronische Klänge für verspielte Rhythmen: fünf Glitch-Schläge, Blips, Ping, Twip, Pop, Bong, Piep, eine Fuzz-Tom und eine gefilterte Snare.

Die Dateien stammen aus der Sample-Sammlung von Sonic Pi (etc/samples). Die Glitch-Schläge hat der Freesound-Nutzer hullum beigesteuert, die elec-Klänge looppool. Laut der README stehen alle unter CC0.

```js
import { render, meta } from './instruments/glitch-perc.mjs';
const hit = await render({ voice: 'glitch1', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `glitch1` | Glitch 1 | `glitch_perc1.flac` |
| `glitch2` | Glitch 2 | `glitch_perc2.flac` |
| `glitch3` | Glitch 3 | `glitch_perc3.flac` |
| `glitch4` | Glitch 4 | `glitch_perc4.flac` |
| `glitch5` | Glitch 5 | `glitch_perc5.flac` |
| `blip` | Blip | `elec_blip.flac` |
| `blip2` | Blip 2 | `elec_blip2.flac` |
| `ping` | Ping | `elec_ping.flac` |
| `twip` | Twip | `elec_twip.flac` |
| `pop` | Pop | `elec_pop.flac` |
| `bong` | Bong | `elec_bong.flac` |
| `beep` | Piep | `elec_beep.flac` |
| `fuzzTom` | Fuzz-Tom | `elec_fuzz_tom.flac` |
| `filterSnare` | Filter-Snare | `elec_filt_snare.flac` |

## Herkunft und Lizenz

- Bibliothek: Sonic Pi Samples (etc/samples) (https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples)
- Urheber: Sonic Pi (Sam Aaron und Mitwirkende), Aufnahmen von Freesound-Nutzern
- Lizenz: CC0 1.0 Universal (CC0-1.0), Namensnennung nicht verpflichtend
- Größe im Repo: 0,65 MB in `samples/glitch-perc/`, Zonenkarte in `instruments/sampled/maps/glitch-perc.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs glitch-perc`
