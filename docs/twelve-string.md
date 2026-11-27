# Zwölfsaitige Gitarre

`instruments/twelve-string.mjs` ist eine akustische Jumbo-Gitarre mit sechs Chören aus Stahlsaiten in Normalstimmung E2 A2 D3 G3 H3 E4. In den vier tiefen Chören läuft neben der Hauptsaite eine dünne Saite eine Oktave höher mit, H und E sind Paare im Einklang. Jeder Ton ist also ein kleiner Akkord aus Grundton und Oktave, und die leicht verstimmten Paare schweben gegeneinander. Daher kommt der breite, glitzernde Klang, den man von Folk und Rock der Sechziger kennt.

```js
import { render, meta } from './instruments/twelve-string.mjs';
// meta.presets: ['pick', 'finger', 'strum'], meta.range: [40, 83]
const note = render({ midi: 45, preset: 'pick', velocity: 0.8, duration: 1.5 });
const chord = render({ midi: 43, preset: 'strum', chord: 'major', direction: 'down' }); // G-Dur
```

Saitenmodell und Resonatorbank kommen aus `instruments/strings-plucked/`, die gemeinsamen Bausteine der Chorinstrumente aus `instruments/mandolin/course.mjs`.

## Saiten und Chöre

Mensur 64,5 cm, Bünde bis 19. Jede Saite ist eine Wellenleiter-Schleife mit Verlust-Tiefpass, Steifigkeits-Allpässen und einem Bruchteil-Allpass, der die Phasenverzögerung der Schleife bei `f0` exakt auf `SR / f0` bringt (siehe `plucked-strings.md`), in zwei Polarisationen.

| Chor | Hauptsaite | `B` leer | Zweite Saite | `B` leer |
|---|---|---|---|---|
| 0 | E2, umsponnen | 1,0·10⁻⁴ | E3, blank | 2,6·10⁻⁵ |
| 1 | A2, umsponnen | 7,0·10⁻⁵ | A3, blank | 2,8·10⁻⁵ |
| 2 | D3, umsponnen | 5,0·10⁻⁵ | D4, blank | 3,0·10⁻⁵ |
| 3 | G3, umsponnen | 4,0·10⁻⁵ | G4, blank | 2,8·10⁻⁵ |
| 4 | H3 | 3,0·10⁻⁵ | H3 im Einklang | 3,0·10⁻⁵ |
| 5 | E4 | 2,8·10⁻⁵ | E4 im Einklang | 2,8·10⁻⁵ |

`B = π³ E d⁴ / (64 T L²)` mit üblichen Stärken (Oktavsaiten 0,2 bis 0,36 mm), gegriffen wächst `B` mit `2^(2·Bund/12)`. Die Hauptsaite bekommt drei Steifigkeits-Allpässe, die dünnen Oktavsaiten keinen, ihre Inharmonizität ist zu klein, um sie zu hören.

Einklangspaare sind um 0,4 bis 1,4 Cent gegeneinander verstimmt, symmetrisch um den Sollton. Die Oktavsaite liegt auf der Seite, von der das Plektrum beim Abschlag kommt: sie klingt zuerst, die Hauptsaite 1,5 bis 4 ms später. Beim Aufschlag ist es umgekehrt. Die Oktavsaite wird mit 75 % der Kraft angeregt.

Abklingzeiten wie bei der Stahlsaitengitarre: T60 beim Grundton 12 s bei 82 Hz und 4 s bei 660 Hz, bei 5 kHz 1,2 bis 1,7 s, bei umsponnenen Saiten 40 % weniger. Nach `duration` dämpft die Hand mit T60 0,12 s ab.

## Anschlag

| Preset | Zupfstelle vom Steg | Kontakt | Ablösung |
|---|---|---|---|
| `pick` | 10 cm, flaches Plektrum | 2 mm | keine |
| `finger` | 14 cm, Daumen und Finger | 11 mm | 0,25 ms |
| `strum` | 12 cm, Plektrum quer über die Saiten | 3 mm | keine |

Die Saite wird zu einem Dreieck ausgelenkt, dessen Steigung als eine Periode Rechteck in die Schleife geht, geglättet über die Kontaktbreite. Die Zupfstelle streut um ±10 %, bei leisem Anschlag wird der Kontakt bis doppelt so breit. Das Abgleiten von Plektrum oder Nagel ist 3 ms Rauschen um 3,5 bis 5 kHz direkt am Steg.

## Schlag und Akkord

Bei `strum` ist `midi` der Grundton, nur seine Tonklasse zählt. Gegriffen wird ein Barré-Akkord in E-Form (Grundton auf der tiefen E-Saite) oder in A-Form (Grundton auf der A-Saite, tiefe E-Saite stumm), je nachdem, welche Form weiter unten am Hals liegt. Bund 0 ergibt die offenen Akkorde E, Em, E7, A, Am, A7:

| `chord` | E-Form | A-Form |
|---|---|---|
| `major` | 0 2 2 1 0 0 | x 0 2 2 2 0 |
| `minor` | 0 2 2 0 0 0 | x 0 2 2 1 0 |
| `seventh` | 0 2 0 1 0 0 | x 0 2 0 2 0 |

Jede Zahl ist relativ zum Barré. Das Plektrum braucht über alle Chöre 30 ms bei voller Stärke und bis 65 ms bei leisem Anschlag, je Chor gestreut. Ein Aufschlag trifft nur die vier hohen Chöre, mit 75 % der Kraft und umgekehrtem Vorzeichen.

## Korpus

Jumbo-Korpus mit kräftig verleimter Decke, die die höhere Saitenspannung trägt. Luftmode bei 95 Hz, Deckenmoden ab 180 Hz (180, 215, 360, 430, 575, 730, 1000 Hz), etwas tiefer als bei der Stahlsaitengitarre in `guitar.mjs`, weil der Korpus größer ist, darüber pseudozufällige, schwächere Moden von 1,1 bis 8 kHz. Parallel geschaltete Zwei-Pol-Resonatoren, dazu 50 % der Stegkraft direkt. Hochpass zweiter Ordnung bei 90 Hz, Hochpass erster Ordnung bei 1,2 kHz als Neigung nach oben, Tiefpass bei 9,5 kHz.

## Parameter

| Name | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 40 bis 83 | 52 | Tonhöhe; bei `strum` der Grundton des Akkords |
| `velocity` | 0,05 bis 1 | 0,8 | Anschlagstärke, steuert Pegel, Helligkeit und Tempo des Schlags |
| `duration` | 0 bis 30 s | 1 | Zeit bis zum Abdämpfen, danach 0,3 s Ausklang |
| `seed` | Zahl | 1 | Streuung von Stimmung (±0,5 Cent), Chorverstimmung, Zupfstelle, Kontaktbreite, Abklingzeit, Schlagtiming |
| `preset` | `pick`, `finger`, `strum` | `pick` | Anschlag |
| `chord` | `major`, `minor`, `seventh` | `major` | Akkord bei `strum` |
| `direction` | `down`, `up` | `down` | Ab- oder Aufschlag |
| `string` | 0 bis 5 | höchster passender Chor | Chor 0 (E2) bis 5 (E4), Bund 0 bis 19, nicht bei `strum` |

Werte außerhalb des Bereichs werden auf den Rand gesetzt. Ein Wert, der keine endliche Zahl ist, ein unbekanntes Preset, ein unbekannter Akkord oder ein Chor, auf dem der Ton nicht liegt, ergeben einen Fehler mit dem Namen des Parameters. Ausgabe ist mono mit 48 kHz.

## Messwerte

Gemessen über jeden Halbton jedes Presets mit drei Seeds und Velocity 0,3 und 1, Notenlänge 1,5 s (792 Töne). Die Stimmung ist die Spektralspitze des Grundtons zwischen 0,1 und 1,4 s (Blackman-Harris-Fenster), bei Velocity 1 mit zwei Seeds je Halbton.

| Messgröße | Ergebnis |
|---|---|
| Lautester Ton bei Velocity 1 | `pick` −3,0, `finger` −3,1, `strum` −3,3 dBFS |
| Lautester Ton mit Standardeinstellungen (Velocity 0,8, Seed 1) | `pick` −6,7, `finger` −6,8, `strum` −5,7 dBFS |
| Stimmung | `pick` höchstens 3,8 Cent (95 % unter 2,5), `finger` höchstens 3,4 Cent (95 % unter 1,7) |
| Größter Sprung von Sample zu Sample | 0,26 |
| Nicht endliche Werte | keine |
| Erstes und letztes Sample | exakt 0 |
| Gleichanteil | höchstens 2·10⁻⁵ |
| Rechenzeit für einen 1 s langen Ton | 37 bis 60 ms Einzelton, 100 bis 210 ms Akkord (24 Saitenschleifen) |
| Hörbeispiel `demos/twelve-string.mjs` | 32,5 s, Spitze −3,0 dBFS, RMS −23,5 dBFS |

## Grenzen

- Die Saiten sind nicht über den Steg gekoppelt. Nicht angeschlagene Saiten schwingen nicht mit.
- Viele Zwölfsaiter werden einen Ganzton oder mehr tiefer gestimmt, um Hals und Decke zu schonen. Das Modell klingt in Normalstimmung.
- Der Schlag kennt nur Barré-Formen, keine offenen Akkorde wie C oder G in der ersten Lage.

## Quellen

- N. H. Fletcher, T. D. Rossing: The Physics of Musical Instruments. 2. Aufl., Springer 1998, Kap. 9.
- J. O. Smith: Physical Audio Signal Processing. Online-Buch, CCRMA Stanford.
- M. Karjalainen, V. Välimäki, T. Tolonen: Plucked-string models: from the Karplus-Strong algorithm to digital waveguides and beyond. Computer Music Journal 22(3), 1998.
