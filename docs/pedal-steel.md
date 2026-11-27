# Pedal-Steel-Gitarre

`instruments/pedal-steel.mjs` ist eine Pedal-Steel-Gitarre mit E9-Stimmung. Das Instrument liegt waagerecht vor dem Spieler, die rechte Hand zupft mit Metall-Fingerpicks, die linke legt eine polierte Stahlstange (Bar) auf die Saiten, ohne sie auf Bünde zu drücken. Die Tonhöhe ändert sich darum stufenlos. Pedale und Kniehebel ziehen einzelne Saiten höher, das Volumenpedal regelt die Lautstärke vor dem Verstärker.

```js
import { render, meta } from './instruments/pedal-steel.mjs';
// meta.presets: ['swell', 'slide', 'pedal', 'picked'], meta.range: [40, 88]
const note = render({ midi: 68, velocity: 0.8, duration: 2, preset: 'slide' });
```

```
node demos/pedal-steel.mjs   # schreibt out/pedal-steel.wav
```

## Saite mit wanderndem Bar

Die Saite ist eine Wellenleiter-Schleife mit veränderlicher Länge aus `instruments/koto/varloop.mjs`: eine Verzögerungsleitung, gelesen an einer gebrochenen Stelle mit Lagrange-Interpolation dritter Ordnung, und ein Verlust-Tiefpass erster Ordnung. Die Leselänge folgt in jedem Sample der aktuellen Frequenz,

```
D(t) = fs / f(t) − τ_LP(f(t))
```

mit der Phasenlaufzeit `τ_LP` des Verlust-Tiefpasses. Gleitet der Bar, ändert sich `f(t)` und die Wellen in der Schleife werden mitgedehnt, wie auf der echten Saite. Zwei Schleifen im Abstand von 0,4 bis 0,7 Cent stehen für die beiden Polarisationen, die eine klingt etwas schneller ab.

Stahlsaiten unter einem Bar klingen lange: die Nachklingzeit des Grundtons ist

```
T60 = 7 s · (150 Hz / f0)^0,35   (auf 0,45 bis 1,3 begrenzt)
```

bei 3,5 kHz 1,3 s. Nach `duration` dämpft die Handkante die Saite ab.

## Anschlag und Tonabnehmer

Der Fingerpick zupft die Saite etwa 12 % der leeren Saitenlänge vor dem Steg. In die Schleife geht eine Periode der Steigung einer Dreiecksauslenkung, geglättet über eine Kontaktbreite von 0,18 bis 0,43 ms (`instruments/strings-plucked/string.mjs`). Die Saite, auf der der Ton liegt, ist die höchste leere Saite der E9-Stimmung (B2 D3 E3 F#3 G#3 B3 D#4 E4 F#4 G#4) unter dem tiefsten Ton der Note.

Der magnetische Tonabnehmer sitzt 7,5 % der Mensur vor dem Steg und misst die Geschwindigkeit der Saite an dieser Stelle. In der Schleife ist das die Differenz der Welle und ihrer um `D_p` verzögerten Kopie,

```
y(n) = x(n) − x(n − D_p),   D_p = 0,075 · fs / f_leer
```

Weil der Abstand zum Steg fest ist und die Wellengeschwindigkeit nicht von der Lage des Bars abhängt, ist `D_p` auch beim Gleiten konstant. Spule und Kabelkapazität bilden einen resonanten Tiefpass bei 4,5 kHz (Güte 1,4).

## Pedal, Verstärker, Lautsprecher

Das Volumenpedal ist ein Potentiometer vor dem Verstärker. Beim Schwellen beginnt es 20 ms nach dem Anschlag und öffnet mit `sin²(π u / 2)` über die Schwellzeit. Der Anschlag selbst ist dann nicht zu hören, nur der anschwellende Ton, der typische weinende Klang. Danach ein sauberer Röhrenverstärker als `tanh(1,1 · x)`, der nur die Spitzen des Anschlags rundet, ein Hochpass bei 75 Hz, eine breite Anhebung um 3 dB bei 2,5 kHz für die Membran des Lautsprechers und ein Tiefpass bei 5,2 kHz.

## Presets

| Preset | Tonhöhe | Volumenpedal | Vibrato des Bars |
|---|---|---|---|
| `swell` | fest | schwillt über 0,55 s an | ±9 Cent, ab 0,35 s |
| `slide` | Bar gleitet ab 60 ms in 0,2 s einen Ganzton hinauf, bremst in den Zielton | offen | ±8 Cent |
| `pedal` | Pedal zieht ab 0,16 s in 0,24 s einen Ganzton höher | schwillt über 0,35 s an | keins |
| `picked` | fest | offen | ±7 Cent |

Der Bar gleitet nach `1 − (1 − u)^2,2` und wird zum Ziel hin langsamer, das Pedal bewegt die Saite gleichmäßiger nach `3u² − 2u³`. Das Vibrato des Bars hat eine Rate von 5,2 bis 5,6 Hz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 40 bis 88 | 64 | Zieltonhöhe, ganzzahlig |
| `velocity` | 0,02 bis 1 | 0,8 | Anschlagstärke, steuert Pegel und Helligkeit |
| `duration` | 0,05 bis 20 s | 1,5 | Zeit bis zum Abdämpfen, danach 0,45 s Ausklang |
| `seed` | Zahl | 1 | Zupfstelle, Verstimmung der Polarisationen, Phase des Vibratos |
| `preset` | `swell`, `slide`, `pedal`, `picked` | `swell` | Spielweise |
| `vibrato` | `on`, `off` | `on` | Vibrato des Bars |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Eine Zahl, die nicht endlich ist, ein unbekanntes Preset oder ein anderer Wert als `on`/`off` ergibt einen Fehler. Ausgabe ist mono mit 48 kHz.

## Messwerte

Jeder Halbton von 40 bis 88, Velocity 0,3, 0,8 und 1, Seeds 1 und 2, Notenlänge 1 s. Die Stimmung ist ohne Vibrato nach dem Gleiten gemessen (0,55 bis 0,95 s):

| Messgröße | `swell` | `slide` | `pedal` | `picked` |
|---|---|---|---|---|
| Lautester Ton bei Velocity 1 | −8,4 dBFS | −3,3 dBFS | −5,7 dBFS | −3,3 dBFS |
| Größter Sprung von Sample zu Sample | 0,08 | 0,28 | 0,15 | 0,28 |
| Stimmung | höchstens 0,6 Cent | höchstens 0,6 Cent | höchstens 0,5 Cent | höchstens 0,6 Cent |
| Rechenzeit für einen Ton von 1 s | unter 0,13 s | unter 0,13 s | unter 0,13 s | unter 0,13 s |

Erstes und letztes Sample sind exakt 0, es gibt keine nicht endlichen Werte, der Gleichanteil liegt unter 4·10⁻⁵. Die großen Sprünge bei `slide` und `picked` kommen vom Anschlag des Metallpicks, bei den Presets mit Schweller ist er ausgeblendet.

## Grenzen

- Jeder Ton ist eine Saite für sich. Akkorde entstehen durch Mischen, das Übersprechen der Saiten über den Steg und das Mitschwingen leerer Saiten fehlt.
- Das Geräusch des Bars auf umsponnenen Saiten fehlt.
- Der Verstärker ist ohne Federhall gerechnet, mit dem Pedal-Steel-Gitarren meist gespielt werden.

## Quellen

- K. Karplus, A. Strong: Digital synthesis of plucked-string and drum timbres. Computer Music Journal 7(2), 1983.
- T. I. Laakso, V. Välimäki, M. Karjalainen, U. K. Laine: Splitting the unit delay. IEEE Signal Processing Magazine 13(1), 1996.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford (Tonabnehmer als Kammfilter in der Saitenschleife).
- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998.
