# West-Coast-Synth

`instruments/west-coast.mjs` folgt der Westküsten-Schule der Synthesizer: Obertöne entstehen durch
Modulation und Faltung, statt aus einem obertonreichen Signal herausgefiltert zu werden. Ein
komplexer Oszillator moduliert den Träger linear in der Frequenz, ein Wavefolder aus fünf
Faltzellen faltet die Welle in sich zurück, und ein Low-Pass-Gate mit Vactrol öffnet Filter und
Lautstärke zugleich. Ein kurzer Impuls auf das Gate gibt den typischen Bongo-Klang, ein gehaltenes
Gate einen Bordun.

Umfang: MIDI 24 bis 96. Ausgabe mono, 48 kHz.

```js
import { render, meta } from './instruments/west-coast.mjs';
// meta.presets: ['bongo', 'pluck', 'bell', 'drone'], meta.lpg: ['combo', 'lowpass', 'vca']
const hit = render({ preset: 'bongo', midi: 50, velocity: 0.9 });
const drone = render({ preset: 'drone', midi: 38, duration: 6, fold: 0.8, lpg: 'lowpass' });
```

| Name | Bedeutung |
| --- | --- |
| `preset` | `bongo`, `pluck`, `bell` oder `drone` |
| `midi` | Tonhöhe 24 bis 96 |
| `velocity` | 0 bis 1. Lädt das Vactrol, lauter heißt also auch heller |
| `duration` | Haltezeit des Gates beim Bordun. Die angeschlagenen Presets geben nur einen Impuls und klingen von selbst aus, für sie zählt der Wert nicht |
| `seed` | Startphasen von Träger, Modulator und LFO |
| `fold` | 0 bis 1, Stärke des Wavefolders. Ohne Angabe die Vorgabe des Presets |
| `lpg` | `combo` (Filter und Lautstärke), `lowpass` (vor allem Filter) oder `vca` (nur Lautstärke). Ohne Angabe die Vorgabe des Presets |

## Signalfluss

```
Modulator (Sinus, f0 · ratio) --lineare FM, durch null--> Träger (Sinus, f0)
  -> Versatz (Symmetrie) -> Wavefolder, 5 Zellen, Antiderivat-Antialiasing
  -> Low-Pass-Gate: Vactrol steuert Tiefpass 2. Ordnung und VCA
  -> Dezimation 4x -> DC-Blocker -> Ausgang
```

Oszillatoren, Folder und Gate rechnen mit 192 kHz.

### Komplexer Oszillator

Der Träger wird linear und durch null moduliert:

```
φ_c[n+1] = φ_c[n] + f0 · (1 + I · sin(2π φ_m)) / fs
```

Weil die Modulation den Mittelwert null hat, bleibt die mittlere Frequenz genau `f0`, auch bei
großem Index. Mit `ratio = 1` oder `2` liegen alle Seitenbänder auf Obertönen von `f0`, mit
`ratio = 3,5` (Preset `bell`) liegen sie bei `f0 · |1 ± 3,5k|`, also unharmonisch, der tiefste
Teilton bleibt aber `f0`. Bei den angeschlagenen Presets sinkt der Index mit dem Vactrol, der
Klang wird beim Ausklingen also reiner.

### Wavefolder

Fünf Faltzellen liegen parallel am Eingang. Jede bleibt unterhalb ihrer Schwelle stumm und gibt
darüber eine Gerade aus, so ist die Kennlinie stückweise linear:

```
F(x) = sgn(x) · (s_0 |x| + Σ_k c_k · max(0, |x| − e_k))
e_k = 0,6; 1,8; 3,0; 4,2; 5,4
Steigungen zwischen den Schwellen: 1; −1,15; 1,05; −0,95; 0,9; −0,85
```

Jede überschrittene Schwelle kehrt die Steigung um, die Welle wird an dieser Stelle gefaltet. Die
Steigungen sind bewusst ungleich, wie bei den Widerständen der echten Schaltung, deshalb sind die
Falten nicht perfekt regelmäßig. Der Eingang ist `drive · (Träger + Symmetrie)` mit
`drive = 0,5 + 6,5 · fold`. Bei voller Stärke läuft der Sinus also über alle fünf Schwellen.

Eine stückweise lineare Kennlinie hat Knicke, und jeder Knick erzeugt Obertöne bis weit über die
Nyquist-Frequenz. Dagegen hilft Antiderivat-Antialiasing erster Ordnung:

```
y[n] = (G(x[n]) − G(x[n−1])) / (x[n] − x[n−1]),   G(x) = ∫ F,
G(x) = ½ s_0 x² + Σ_k ½ c_k · max(0, |x| − e_k)²
```

Statt den Wert an einem Punkt zu nehmen, mittelt diese Formel die Kennlinie exakt über das Stück
zwischen zwei Samples. Bei fast gleichen Eingängen gilt `F` am Mittelpunkt. Zusammen mit der
vierfachen Überabtastung liegen Spiegelfrequenzen beim Bordun mit voller Faltung 52 bis 67 dB unter
dem Nutzsignal (gemessen bei MIDI 60 bis 96).

### Low-Pass-Gate mit Vactrol

Ein Vactrol ist eine Leuchtdiode und ein Fotowiderstand in einem dunklen Gehäuse. Das Licht senkt
den Widerstand schnell, im Dunkeln steigt er langsam wieder an, und zwar umso langsamer, je
dunkler die Zelle schon ist. Das Modell führt einen Leitwert `g`:

```
Licht an (c > g):  g += (c − g) / (τ_on · fs)
Licht aus:         g −= g / (τ_off · fs · (1 + 2,5 · (1 − g/g_max)))
```

`c` ist der Steuerstrom: bei den angeschlagenen Presets 3 bis 4 ms lang `0,25 + 0,75 · velocity`,
beim Bordun so lange wie `duration`. Die Abklingzeit wächst also beim Ausklingen auf das 3,5-Fache.
Am Anfang fällt der Ton schnell, dann zieht er sich lang hin, wie bei einer angeschlagenen Trommel.
Die Note endet, wenn `g` 60 dB unter dem Höchstwert liegt, spätestens drei Sekunden nach dem Gate.

Derselbe Leitwert steuert einen Tiefpass zweiter Ordnung und den Pegel:

```
fc = 45 Hz · 2^(9 · (g/g_max)^0,7)        (45 Hz bis 23 kHz)
combo:   Pegel ∝ g
lowpass: Pegel ∝ min(1, 5 g/g_max)
vca:     kein Filter, Pegel ∝ g
```

Im Modus `combo` schließen Filter und Lautstärke zusammen, der Ton wird beim Leiserwerden auch
dunkler. Das unterscheidet ein Low-Pass-Gate von einem VCA mit Hüllkurve.

## Presets

| Preset | Verhältnis | Index | Fold | Gate | τ_off |
| --- | --- | --- | --- | --- | --- |
| `bongo` | 1 | 0,5 | 0,22 | Impuls 3 ms, combo | 35 ms |
| `pluck` | 2 | 1,2 | 0,5 | Impuls 4 ms, combo | 90 ms |
| `bell` | 3,5 | 1,6 | 0,15 | Impuls 3 ms, combo | 0,25 s |
| `drone` | 1 | 0,8 | 0,55, LFO 0,13 Hz | gehalten, lowpass | 50 ms |

## Messungen

Grundton des Oszillators mit gehaltenem Gate, ohne Faltung und ohne Filter (Modus `vca`), MIDI 24
bis 96: unter 0,1 Cent Abweichung, denn die mittlere Frequenz ist durch die Konstruktion genau
`f0`. Mit Faltung kann der Grundton beim Durchfahren einer Falte kurz die Phase wechseln, und im
Modus `combo` schiebt das schließende Filter die Phase. Beides zieht den gemessenen Ton für einen
Moment um einige Cent, wie bei der echten Schaltung. Spitzen bei Velocity 1 zwischen −5 und
−3 dBFS.

## Demo

`node demos/west-coast.mjs` schreibt `out/west-coast.wav`: ein Bongo-Muster in Sechzehnteln in
D-Dorisch mit 100 BPM, Zupfer in einem Fünferzyklus mit wachsender Faltung, Glocken auf jedem Takt
und ein Bordun auf D.

## Quellen

- S. Bilbao, F. Esqueda, J. Parker, V. Välimäki: Antiderivative Antialiasing for Memoryless
  Nonlinearities. IEEE Signal Processing Letters 24(7), 2017.
- J. Parker, V. Zavalishin, E. Le Bivic: Reducing the Aliasing of Nonlinear Waveshaping Using
  Continuous-Time Convolution. DAFx 2016.
- J. Chowning: The Synthesis of Complex Audio Spectra by Means of Frequency Modulation. Journal of
  the Audio Engineering Society 21(7), 1973.

Der Code ist eigenständig geschrieben. Aus den Quellen stammen nur Verfahren, kein Code.
