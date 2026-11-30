# Boom-Bap-Kit (staubig)

Ein akustisches Schlagzeug, aufbereitet wie aus einem Sampler der späten Achtziger: Tiefpass bei 9 kHz, Abtastung mit
26 kHz ohne Anti-Aliasing-Filter, 12 Bit und eine weiche Sättigung. Kick und Snare gibt es in zwei Anschlagstärken.
Für Boom-Bap, Deutschrap im Stil der Neunziger und die entspannten Beats bei Cro.

Dateien:

- `instruments/boom-bap-kit.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/boom-bap-kit.mjs`: Zonenkarte (erzeugt)
- `samples/boom-bap-kit/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## Pads

| Pad | Name | Aufnahme (Sonic Pi, `etc/samples`) |
| --- | --- | --- |
| `kick` | Kick | `drum_bass_soft` (leise), `drum_bass_hard` (laut), menegass |
| `kickHeavy` | Kick schwer | `drum_heavy_kick`, Zajo |
| `snare` | Snare | `drum_snare_soft` (leise), `drum_snare_hard` (laut), menegass |
| `snare2` | Snare 2 | `sn_dolf`, Dolfeus |
| `hihatClosed` | Hi-Hat zu | `drum_cymbal_closed`, menegass |
| `hihatPedal` | Hi-Hat Pedal | `drum_cymbal_pedal`, menegass |
| `hihatOpen` | Hi-Hat offen | `drum_cymbal_open`, menegass |
| `snap` | Fingerschnippen | `perc_snap2`, Peram |

## Grenzen

Kein Shaker und kein Rimshot. Die Aufbereitung (`dustProcess` in `scripts/sample-defs/pop.mjs`) ist ein Modell, keine
Aufnahme aus einem echten Sampler.

## Quelle

Sonic Pi Samples (`etc/samples`), https://github.com/sonic-pi-net/sonic-pi/tree/dev/etc/samples, laut der README dort
unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), ursprünglich Aufnahmen von Freesound-Nutzern
(menegass, Zajo, Dolfeus, Peram). Bearbeitet wie oben beschrieben, nach 44,1 kHz/16 Bit gewandelt, Pegel angeglichen.
Neu aufbereiten: `node scripts/build-samples.mjs boom-bap-kit`.
