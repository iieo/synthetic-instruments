# Okarina

Physikalisches Modell einer Okarina mit zwölf Löchern in drei Größen. Die Okarina ist eine Gefäßflöte: Der Luftstrahl aus dem Kernspalt trifft wie bei der Blockflöte auf eine Schneide, aber dahinter liegt kein Rohr, sondern ein geschlossener Hohlraum aus Ton. Keine Samples.

Der Strahl, Atem und Zunge sind in [recorder.md](recorder.md) beschrieben (Abschnitte „Die Strahlmaschine“ und „Gefäß“). Hier steht, was die Okarina davon unterscheidet.

Dateien:

- `instruments/ocarina.mjs`: das Instrument
- `instruments/ocarina/tuning.mjs`: gemessene Stimmkorrektur, erzeugt mit `node instruments/recorder/calibrate.mjs ocarina`
- `demos/ocarina.mjs`: ein kleines Lied in C-Dur auf Alt-, Bass- und Sopranokarina, schreibt `out/ocarina.wav`

## Aufruf

```js
import { render } from './instruments/ocarina.mjs';

const y = render({ midi: 76, velocity: 0.6, duration: 1, preset: 'alto' });
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 57 bis 101, auch gebrochen | 76 | Tonhöhe, wird auf den Bereich begrenzt |
| `velocity` | 0 bis 1 | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen des Atems |
| `seed` | beliebige Zahl | 1 | Atemrauschen und Drift |
| `preset` | `'soprano'`, `'alto'`, `'bass'` | `'alto'` | Größe |
| `vibrato` | `false`, `true`, 0 bis 2 | an | Atemvibrato, eine Zahl skaliert die Tiefe |
| `articulation` | `'tongue'`, `'legato'` | `'tongue'` | gestoßen oder gebunden |

Ergebnis: `Float64Array`, Mono, 48 kHz, mit Ausklang, erstes und letztes Sample null. Unbekannte Presets und Artikulationen sowie nicht endliche Zahlen werfen einen Fehler.

Üblicher Umfang (`meta.ranges`): Sopran A5 bis F7 (81 bis 101), Alt A4 bis F6 (69 bis 89), Bass A3 bis F5 (57 bis 77).

## Helmholtz-Resonator

Die Luft im Gefäß wirkt als Feder, die Luft im Fenster und in den offenen Löchern als Masse. Das ergibt eine einzige Resonanz

```
f_H = c / 2π · √(A / (V · L_eff))
```

mit der gesamten offenen Fläche `A`, dem Volumen `V` und der wirksamen Halslänge `L_eff`. Die Tonhöhe hängt deshalb nur davon ab, wie viel Fläche offen ist, nicht davon, welche Löcher. Anders als ein Rohr hat das Gefäß keine harmonischen Oberresonanzen in der Nähe, die nächsten Eigenschwingungen des Hohlraums liegen weit oben und unharmonisch. Darum klingt die Okarina fast wie ein Sinus, und sie kann nicht überblasen: Ihr Umfang endet bei etwa einer Oktave und einer Sexte.

Das Modell ist ein gedämpfter Schwinger mit der Güte `Q` (siehe `vesselTone`), Kennfrequenz gleich der gespielten Frequenz. Der Strahl liest den Fluss durch das Fenster mit einer Laufzeit von 0,45 Perioden und einem Tiefpass bei `3 f`, speist ihn mit `G` = 0,15, `s` = 1,5, `b` = 0,5 und `a` = 0,3 zurück. Abgestrahlt wird die Ableitung von `v + e · q`. Der Strahlanteil `e · q` bringt die schwachen Obertöne: gemessen liegt der zweite Teilton 36 bis 50 dB unter dem Grundton, der dritte 25 bis 33 dB, der fünfte 29 bis 37 dB.

Ein Druckpuls von 4 ms in den Hohlraum stößt die Schwingung beim Einsatz an. Ohne ihn wuchs sie bei der Bassokarina aus dem Rauschen heraus und brauchte über 0,2 s.

| | Sopran | Alt | Bass |
|---|---|---|---|
| Güte `Q` | 22 | 28 | 35 |
| Strahlanteil `e` | 0,3 | 0,25 | 0,2 |
| Anblasgeräusch | 0,2 | 0,25 | 0,35 |
| Anstieg | 20 ms | 20 ms | 30 ms |

Kleine Gefäße verlieren mehr durch Fenster und Löcher, ihre Güte ist kleiner und ihr Strahlanteil im Klang größer. Gemeinsam: `P₀ = 0,6 + 0,4 · velocity`, Vibrato 5,2 Hz mit ±5 % Druck bei Tiefe 0,6, Einsatz nach 0,3 s. Pegel `0,42 · Preset-Pegel · (0,4 + 0,6 · velocity)`.

## Messungen

- Ohne Korrektur liegt die Okarina 7 bis 24 Cent zu hoch, weil die Phase des Strahls den Ton über die Resonanz zieht. Mit der Tabelle: größte Abweichung 1,9 Cent über alle Halbtöne, Presets und Anschlagstärken 0,05 bis 1, mit anderen Seeds als bei der Kalibrierung.
- Rauschanteil im gehaltenen Ton −26 bis −29 dB.
- Ansprache: bei der Bassokarina auf A3 und `velocity` 0,05 ist der Ton nach etwa 0,1 s fast voll da, bei Alt und Sopran schneller.
- Ein Ton von 1 s rechnet in etwa 50 ms.
