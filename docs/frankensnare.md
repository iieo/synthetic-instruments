# Snare-Sammlung (Frankensnare)

`instruments/frankensnare.mjs` spielt zehn Snaredrums aus Frankensnare, jede auf einem eigenen Pad.

```js
import { render, meta } from './instruments/frankensnare.mjs';
// meta.voices: ["snareAsh10","snareSteel12","snareBirch13","snareMaple14","snareMapleDeep14","snareAlu14","snareBirch14","snareSapele16","snareAlder20","snareMahogany22"]
const hit = render({ voice: 'snareAsh10', velocity: 0.8, seed: 1 });
```

| Pad | Klang | Stufen | Wechsel |
|---|---|---|---|
| `snareAsh10` | Snare 10" Esche | 2 | 2 |
| `snareSteel12` | Snare 12" Stahl | 2 | 2 |
| `snareBirch13` | Snare 13" Birke | 2 | 2 |
| `snareMaple14` | Snare 14" Ahorn flach | 2 | 2 |
| `snareMapleDeep14` | Snare 14" Ahorn | 2 | 2 |
| `snareAlu14` | Snare 14" Aluminium | 2 | 2 |
| `snareBirch14` | Snare 14" Birke | 2 | 2 |
| `snareSapele16` | Snare 16" Sapeli | 2 | 2 |
| `snareAlder20` | Snare 20" Erle | 2 | 2 |
| `snareMahogany22` | Snare 22" Mahagoni | 2 | 2 |

Stufen sind die Velocity-Stufen, Wechsel die Zahl der Anschläge, die sich bei gleicher Stärke abwechseln (Round Robin).

## Aufnahme

Frankensnare sammelt über 20 Snares mit Stöcken, Besen, Rimshots und präparierten Fellen. Ausgewählt sind zehn Trommeln mit normalem Schlag in die Mitte, von 10 Zoll Esche bis 22 Zoll Mahagoni. Je Schlag sind oberes und unteres Mikrofon und Overhead gemischt (1 : 0,5 : 0,8).

## Aufbereitung

10 Pads mit zusammen 40 Stereo-Samples (4,2 MB). Je Pad die mittlere und die lauteste Anschlagstufe mit zwei Anschlägen im Wechsel, jeweils auf 0,6 s begrenzt.

Die Zonenkarte steht in `instruments/sampled/maps/frankensnare.mjs`, die Auswahl der Samples in `scripts/sample-defs/karoryfer.mjs`. Neu erzeugen mit `node scripts/build-samples.mjs frankensnare`, prüfen mit `node scripts/test-sampled.mjs`.

## Herkunft

Karoryfer Frankensnare von Karoryfer Samples, https://github.com/sfzinstruments/karoryfer.frankensnare. Lizenz: CC0 1.0 Universal (CC0-1.0). Details und Quelldateien in `samples/frankensnare/README.md`.
