# Clavinet

Ein elektrisches Clavinet mit zwei Tonabnehmern, Klangschaltern und Dämpferschieber, aus der
angeschlagenen Saite und einem Modell des Magnet-Tonabnehmers gerechnet. Kein Sample.

Datei: `instruments/clavinet.mjs`. Mitbenutzt werden `biquad` aus `instruments/drums/dsp.mjs` und
`logInterp` aus `instruments/mallets/core.mjs`. Demo: `node demos/clavinet.mjs` schreibt
`out/clavinet.wav`.

## Schnittstelle

```js
import { render } from './instruments/clavinet.mjs';
render({ midi: 52, velocity: 0.9, duration: 0.2, preset: 'full', seed: 1 }); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Bedeutung |
| --- | --- | --- |
| `midi` | 29 bis 88 (F1 bis E6), Standard 60 | Taste, 60 Tasten wie beim Original |
| `velocity` | 0,01 bis 1, Standard 0,8 | Wie hart die Tangente die Saite trifft: lauter und heller |
| `duration` | 0,02 bis 20 s, Standard 0,5 | Haltedauer. Danach verlässt die Tangente die Saite und der Wollfilz dämpft sie |
| `preset` | `bright`, `mellow`, `full`, `phase`, `muted`, Standard `full` | Tonabnehmer, Klangschalter, Dämpfer |
| `seed` | beliebige Zahl | Kleine Streuung von Inharmonizität und Härte der Tangente |

Werte außerhalb der Bereiche werden auf die Grenze gesetzt, `midi` wird gerundet. NaN, unendliche
Werte und Text statt einer Zahl werfen einen Fehler mit dem Namen des Parameters, ebenso ein
unbekanntes Preset. Gleicher Seed, gleiche Samples.

## Saite und Tangente

Die Taste drückt eine Tangente mit Gummikappe von unten gegen die Saite und hält sie dort gegen
einen Amboss. Die Tangente ist damit das neue Ende der Saite. Vor dem Anschlag liegt die Saite
gerade, danach ist ihre Ruhelage die Gerade von der um h angehobenen Tangente zum Steg. Relativ dazu
startet die Saite mit der Form −h(1 − s/L), s läuft von der Tangente zum Steg. Die Sinusreihe dieser
Rampe gibt die Amplitude jeder Mode:

```
c_m = −2h / (m π) · 1 / √(1 + (f_m / f_c)²)
f_m = f₀ · m · √((1 + B m²) / (1 + B))
```

Der zweite Faktor ist die Gummikappe: Sie wird beim Aufprall flachgedrückt, ein härterer Anschlag
macht den Kontakt steifer, f_c = 800 Hz + 2600 Hz · velocity. Die Hubhöhe ist h = 0,25 + 0,75 ·
velocity. Der erste Teilton liegt genau auf f₀ (A = 440 Hz, gleichstufig). B wächst von 2·10⁻⁵ im
Bass auf höchstens 6·10⁻⁴, die Saitenlänge L von 0,70 m (F1) auf 0,175 m (E6).

Gerechnet werden alle Moden bis 9,5 kHz, jede als gedämpfte komplexe Schwingung in Kosinusphase.
T60 des Grundtons bei gehaltener Taste: 6 s bei F1, 4,5 s bei A2, 2,6 s bei A4, 1,3 s bei E6, für
höhere Teiltöne T60(f) = T₁ / (1 + (f / 1,8 kHz)^1,3).

Beim Loslassen springt die Saite zurück auf die Gerade ohne Tangente. Das ist dieselbe Rampe mit
umgekehrtem Vorzeichen, sie kommt als zweiter Satz Moden dazu, und beide klingen ab jetzt mit dem
T60 des Wollfilzes, 0,05 s + 0,04 s · (110 Hz / f₀)^0,3. Daraus entsteht von selbst das kurze
Abklopfgeräusch beim Loslassen.

Die Tangente fährt nicht unendlich schnell. Anschlag und Rückweg werden deshalb mit einem
Hann-Fenster geglättet: beim Anschlag 0,15 bis 0,4 ms je nach velocity (höchstens 0,35 Perioden des
Grundtons), beim Loslassen 3 ms, weil der Finger die Taste langsamer freigibt, als die Tangente
aufschlägt.

## Tonabnehmer

Zwei Magnet-Tonabnehmer liegen 4,5 cm und 11 cm vor dem Steg. Weil die Saiten nach oben kürzer
werden, liegt derselbe Tonabnehmer im Diskant relativ weiter vom Steg weg. Jeder sieht die
Auslenkung an seiner Stelle s_p, also die statische Anhebung h·(d/L) plus Σ c_m sin(m π s_p / L).
Der Fluss durch die Spule wächst schneller, wenn die Saite näher kommt:

```
Φ = u + 0,22 · u²
U_Spule ∝ dΦ / dt
```

Das quadratische Glied liefert die leichte Verzerrung eines echten Tonabnehmers. Weil die Moden bei
9,5 kHz enden, reicht es bis 19 kHz und spiegelt nichts. Danach folgen die Resonanz der Spule mit
dem Kabel (Peak 4,3 kHz, +4 dB) und ein Tiefpass bei 7,5 kHz.

## Presets

| Preset | Tonabnehmer | Klangschalter | Sonstiges |
| --- | --- | --- | --- |
| `bright` | unterer (am Steg) | Brilliant: Hochpass 320 Hz, Höhen +4 dB ab 2,5 kHz | dünn, schneidend |
| `mellow` | oberer | Soft: Tiefpass 1,3 kHz | rund, dunkel |
| `full` | beide gleichphasig | Medium: Hochpass 90 Hz | der Standardklang |
| `phase` | beide gegenphasig | Treble: Hochpass 190 Hz, Höhen +2 dB | hohl, die tiefen Moden heben sich teilweise auf |
| `muted` | beide | Medium | Schaumstoffstreifen des Dämpferschiebers liegt an: T60 höchstens 0,32 s / (1 + f / 700 Hz) |

Jedes Preset hat einen eigenen Pegel, damit alle bei velocity 1 bei etwa −3 dBFS enden. Zusätzlich
wird der Pegel mit (L / 0,70 m)^0,6 an die Saitenlänge angepasst, sonst wären die kurzen
Diskantsaiten viel lauter.

## Messwerte

Tonhöhe des ersten Teiltons (Hann-Fenster, Spitzensuche) über den ganzen Umfang höchstens 0,05 Cent
daneben, bei `muted` im tiefen Bass 0,5 Cent, weil der Ton dort nach wenigen Perioden verklungen ist.

Prüfung über jede dritte Taste, velocity 0,3 und 1, je drei Seeds:

| Preset | lautester Fall | leisester Fall bei velocity 1 |
| --- | --- | --- |
| `bright` | −2,7 dBFS | −8,6 dBFS |
| `mellow` | −3,1 dBFS | −7,6 dBFS |
| `full` | −2,9 dBFS | −5,4 dBFS |
| `phase` | −2,5 dBFS | −6,2 dBFS |
| `muted` | −2,8 dBFS | −9,2 dBFS |

Kein ungültiger Wert, Gleichanteil unter 10⁻⁸ der Spitze (die Spannung ist eine Ableitung). Der
größte Sprung von Sample zu Sample liegt bei 0,4 bis 0,55 der Spitze. Das ist der Anschlag, bei dem
alle Moden in Phase starten und ein Knick über die Saite läuft: das typische Schnalzen. Der Pegel
der Spitze liegt deshalb rund 20 dB über dem Effektivwert.

Rechenzeit: eine 1-Sekunden-Note höchstens 110 ms (F1, `mellow`).

## Grenzen

* Die Saite ist eine Modensumme. Die Rückwirkung der Tangente während des Kontakts fehlt, ebenso
  die horizontale Polarisation.
* Nach dem Loslassen schwingt die Saite im Modell mit derselben Länge weiter. In Wirklichkeit wird
  sie länger und gleich danach vom Filz gebremst, die Tonhöhe sinkt dabei kurz.
* Kein Verstärker, keine Effekte (kein Wah, kein Phaser), mono.

## Quellen

* N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. Springer 1998, Kapitel 2 (Saite
  mit bewegtem Ende) und 12.
* Hohner Clavinet D6, Serviceunterlagen und Schaltplan der Tonabnehmer und Klangschalter.
* N. G. Horton, T. R. Moore: Modeling the magnetic pickup of an electric guitar. Am. J. Phys. 77
  (2009), für die nichtlineare Kennlinie.
