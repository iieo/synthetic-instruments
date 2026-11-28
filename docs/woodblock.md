# Holzblock und Claves

Chromatisch gestimmte Holzblöcke, Claves und ein Granitblock, jeweils aus einer kleinen Bank
gedämpfter Moden und einem kurzen Anschlagsgeräusch gerechnet. Kein Sample.

Datei: `instruments/woodblock.mjs`, nur `lib/audio.mjs` wird mitbenutzt. Eine Demo unter `demos/`
gibt es nicht.

## Schnittstelle

```js
import { render, meta } from './instruments/woodblock.mjs';
// meta.presets: ['woodblock', 'clave', 'granite'], meta.range: [60, 96]
render({ midi: 78, velocity: 0.8, preset: 'clave', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 60 bis 96 (C4 bis C7), Standard 78 | Tonhöhe der tiefsten starken Mode. Wird nicht gerundet |
| `velocity` | 0,02 bis 1, Standard 0,8 | Lautstärke und Helligkeit |
| `duration` | 0,06 bis 4 s, Standard 0,6 | Begrenzt nur die Länge des Puffers, siehe unten |
| `preset` | `woodblock`, `clave`, `granite`, Standard `woodblock` | Instrument |
| `seed` | Zahl, Standard 1 | Verstimmung, Streuung von Frequenz, Pegel und Abklingzeit der Moden |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, nicht endliche Werte durch den Standard
ersetzt, ein unbekanntes Preset fällt still auf `woodblock` zurück. Gleiche Parameter ergeben
dieselben Samples.

Die Länge ist min(max(0,18 s, duration), Länge des Presets · p) mit
p = (780 Hz / f₀)^0,28, begrenzt auf 0,65 bis 1,45. Tiefe Blöcke klingen also länger. Eine kurze
`duration` schneidet den Klang ab und blendet ihn über 20 ms aus. Gedämpft wird nicht.

## Moden

f₀ wird je Seed um höchstens ±1,25 Cent verstimmt. Jede Mode ist ein Paar: ein Anteil mit Pegel 0,72
auf der Frequenz und einer mit 0,34 auf f · (1 + s · (0,7 bis 1,3)), der mit 78 % der Zeitkonstante
abklingt. Gerechnet wird mit einem rotierenden komplexen Zeiger, über 6 Samples eingeblendet.

* Frequenz f₀ · Verhältnis, alle Moden außer dem Grundton zufällig um ±0,75 % verschoben.
* Pegel: Grundmode voll, höhere Moden mal 0,06 + 0,94 · velocity^(1,05 + 0,45 k), dazu ±7 % Streuung.
* Zeitkonstante: Basis des Presets · p · Faktor der Mode · (0,9 bis 1,1), mindestens 8 ms.

| Preset | Verhältnisse | Basis-Zeitkonstante | Länge | Kommentar im Code |
| --- | --- | --- | --- | --- |
| `woodblock` | 1; 1,56; 2,38; 3,52; 4,95; 6,4 | 72 ms | 0,34 s | Schlitzhohlraum und Wände eines hohlen Hartholzblocks |
| `clave` | 0,52; 1; 2,756; 5,404; 8,2 | 56 ms | 0,28 s | Verhältnisse des frei schwingenden Stabs (1; 2,756; 5,404), dazu der Hohlraum der Hand bei 0,52 |
| `granite` | 1; 1,44; 2,16; 3,12; 4,35 | 95 ms | 0,42 s | wärmerer hohler Tempel- oder Granitblock |

Pegel und Zeitfaktoren der Moden:

| Preset | Pegel | Zeitfaktor | s |
| --- | --- | --- | --- |
| `woodblock` | 1; 0,48; 0,44; 0,34; 0,24; 0,16 | 1; 0,84; 0,74; 0,58; 0,42; 0,30 | 0,3 bis 1,6 % |
| `clave` | 0,24; 1; 0,54; 0,32; 0,18 | 0,68; 1; 0,72; 0,48; 0,30 | 0,22 bis 1,2 % |
| `granite` | 1; 0,52; 0,42; 0,30; 0,20 | 1; 0,82; 0,70; 0,54; 0,38 | 0,38 bis 1,4 % |

Bei den Claves liegt die Mode bei 0,52 · f₀ unter dem angegebenen Ton. Sie wird wie der Grundton
nicht nach velocity gewichtet.

## Anschlag

14 ms Rauschen durch zwei Bandpässe: einer bei der Klickfrequenz des Presets · (0,65 + 0,75 ·
velocity), Q 2,2, abklingend mit (2 − 0,9 · velocity) ms, einer bei 1,15 · f₀ (350 bis 4200 Hz,
Q 4,5), abklingend mit 4,5 ms und Anteil 0,45. Das Ganze mal 0,3 + 0,9 · velocity.

| Preset | Klickfrequenz | Anteil Klick |
| --- | --- | --- |
| `woodblock` | 3400 Hz | 0,72 |
| `clave` | 4800 Hz | 0,88 |
| `granite` | 2500 Hz | 0,62 |

## Ausgang

Tiefpass bei Basis + Spanne · velocity^1,75 + 0,45 · f₀ (700 bis 15 500 Hz; Basis und Spanne:
`woodblock` 620 und 11 200 Hz, `clave` 760 und 12 500 Hz, `granite` 540 und 9200 Hz), Hochpass bei
120 Hz, Pegel 0,03 + 0,97 · velocity^1,55 mal 0,42, 0,46 oder 0,38. Frühe Reflexionen bei 6,1, 12,7,
20,9 und 31,1 ms (Tiefpass 4,6 kHz, Anteil 0,18). Weicher Begrenzer ab 0,78 bis höchstens 0,9,
Einblenden über 5 Samples, Ausblenden über 20 ms.

## Messwerte

Jede dritte Taste und die oberste, velocity 0,3 und 1, Seeds 1 und 2, Standarddauer. Rechenzeit für
`duration` 1 s bei velocity 1 auf dem Entwicklungsrechner.

| Preset | lautester Fall | leisester Fall bei velocity 1 | größter Sprung / Spitze | Länge | Rechenzeit |
| --- | --- | --- | --- | --- | --- |
| `woodblock` | −1,8 dBFS | −6,2 dBFS | 0,64 | 0,26 bis 0,46 s | höchstens 12 ms |
| `clave` | −1,3 dBFS | −6,3 dBFS | 0,65 | 0,21 bis 0,38 s | höchstens 2 ms |
| `granite` | −1,8 dBFS | −7,5 dBFS | 0,53 | 0,32 bis 0,57 s | höchstens 1 ms |

Bei velocity 0,3 liegt die Spitze bei höchstens −19,8 dBFS. Kein ungültiger Wert, erstes und letztes
Sample sind 0, der Gleichanteil liegt unter 3 · 10⁻⁵. Einzelne Töne bei velocity 1 erreichen den
Begrenzer.

## Grenzen

* Die Moden sind feste Verhältnisse je Preset, kein Modell von Block, Schlitz oder Stab. Ort und
  Material des Schlägels gehen nicht ein.
* `granite` ist nur ein anderer Satz von Moden und Abklingzeiten. Eigenschaften von Stein sind nicht
  nachgebildet.
* `duration` hält keinen Ton und dämpft nicht, sie kürzt nur den Puffer.

## Quellen

Der Code nennt keine Quellen. Die Stabverhältnisse 1; 2,756; 5,404 sind im Kommentar als die des frei
schwingenden Stabs bezeichnet.
