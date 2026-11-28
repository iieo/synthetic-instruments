# Elektro-Kit (uzu)

Ein kleines elektronisches Kit, analog nachbearbeitet: zwei Kicks und Snares, Clap, Rimshot, Hi-Hats, Toms, Ride, Crash, Cowbell, Tamburin und zwei Klänge vom Modularsynthesizer.

Die Klänge stammen aus uzu-drumkit von TidalCycles. Mot4i hat analog bearbeitete Samples beigesteuert, Switch Angel synthetisierte Schläge, die durch einen analogen Kompressor liefen, und die beiden Modular-Pads haben Ludens und Switch Angel an einem Modularsynthesizer aufgenommen. Den Amen-Break im Ordner brk enthält das Kit nicht.

```js
import { render, meta } from './instruments/kit-uzu.mjs';
const hit = await render({ voice: 'kick', velocity: 0.9, seed: 1 }); // Float32Array, mono, 48 kHz
```

`meta.voices` listet die Pads. Die Anschlagstärke steuert nur den Pegel. Pads mit mehreren Quelldateien wechseln je nach `seed` zwischen ihnen.

## Pads

| Pad | Name | Quelldatei |
| --- | --- | --- |
| `kick` | Kick | `10_bd_switchangel.wav` |
| `kickAlt` | Kick 2 | `13_bd_mot4i.wav` |
| `snare` | Snare | `11_sd_switchangel_3.wav` |
| `snareAlt` | Snare 2 | `13_sd_switchangel_2.wav` |
| `clap` | Clap | `10_cp_switchangel.wav` |
| `rim` | Rimshot | `10_rim_switchangel.wav` |
| `hihatClosed` | Hi-Hat zu | `10_hh_switchangel.wav`, `12_hh_switchangel.wav` |
| `hihatOpen` | Hi-Hat offen | `11_oh_switchangel.wav` |
| `tomLow` | Tom tief | `10_lt_mot4i.wav` |
| `tomMid` | Tom mittel | `10_mt_mot4i.wav` |
| `tomHigh` | Tom hoch | `10_ht_mot4i.wav` |
| `ride` | Ride | `10_rd_switchangel.wav` |
| `crash` | Crash | `11_cr_mot4i.wav` |
| `cowbell` | Cowbell | `10_perc_switchangel.wav` |
| `tambourine` | Tamburin | `10_tb.wav` |
| `mod1` | Modular 1 | `12_misc_switchangel_ludens.wav` |
| `mod2` | Modular 2 | `13_misc_switchangel_ludens.wav` |

## Herkunft und Lizenz

- Bibliothek: uzu-drumkit (https://github.com/tidalcycles/uzu-drumkit)
- Urheber: TidalCycles (Mot4i, Switch Angel, Ludens)
- Lizenz: The Unlicense (Unlicense), Namensnennung nicht verpflichtend
- Größe im Repo: 0,74 MB in `samples/kit-uzu/`, Zonenkarte in `instruments/sampled/maps/kit-uzu.mjs`
- Neu aufbereiten: `node scripts/build-samples.mjs kit-uzu`
