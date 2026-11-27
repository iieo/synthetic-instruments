# Rahmentrommel

Ein Ziegenfell auf einem flachen Holzreifen, hinten offen. Drei Arten sind modelliert: der irische Bodhrán (18 Zoll), mit einem Stock mit zwei Enden geschlagen (Tipper), die Tar (16 Zoll), mit den Fingern gespielt, und die kleine Riq (8½ Zoll) mit fünf Paar Messingschellen im Rahmen. Beim Bodhrán und der Tar drückt die zweite Hand von hinten gegen das Fell und verändert damit die Tonhöhe.

```js
import { render } from './instruments/frame-drum.mjs';
const down = render({ voice: 'bodhran-down', velocity: 0.9, press: 0.4, bend: 0, seed: 1 });
const tek = render({ voice: 'riq-tek', velocity: 0.8, jingles: 0.7 });
// Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Wirkung |
| --- | --- | --- | --- |
| `voice` | siehe Schläge unten | `bodhran-down` | Trommel und Schlag |
| `velocity` | 0,02 bis 1 | 0,8 | Schlaggeschwindigkeit, wirkt auf Pegel und Helligkeit |
| `press` | 0 bis 1 | 0 | Druck der Hand hinter dem Fell (Bodhrán und Tar) |
| `bend` | −1 bis 1 | 0 | Änderung des Drucks während des Klangs: positiv drückt nach, negativ lässt los |
| `jingles` | 0 bis 1 | 0,7 | Stärke der Schellen bei Dum und Tek der Riq |
| `seed` | beliebige Zahl | 1 | kleine Streuung von Schlagort, Winkel und Kontakt |

Werte außerhalb der Bereiche werden begrenzt, nicht endliche Zahlen, unbekannte Schläge und unbekannte Optionen werfen einen Fehler mit dem Namen des Parameters. Gleicher Seed ergibt identische Samples. `press` und `bend` wirken nicht auf die Riq.

Demo: `node demos/frame-drum.mjs` schreibt `out/frame-drum.wav` (mono, etwa 37 s): ein Reel auf dem Bodhrán mit 112 BPM, mit Triolen, Rahmenschlägen, gedrückten Takten und einem Takt, in dem die Hand den Ton hochschiebt, dann ein Maqsum auf der Riq und ein Baladi auf der Tar, das mit einem fallenden Dum endet.

## Modell

Fell und Kontakt rechnet derselbe Kern wie bei den [Congas](congas.md), dort stehen die Formeln. Die Rahmentrommel hat keinen Korpus. Neu sind die Abstrahlung als Dipol, die drückende Hand und die Schellen.

**Fell.** Ziegenhaut von 0,4 mm (0,5 kg/m²) bei niedriger Spannung, auf der Riq dünner (0,3 mm, 0,3 kg/m²) und straff:

| | Radius | Spannung | (0,1), (1,1), (2,1), (0,2) | Moden bis |
| --- | --- | --- | --- | --- |
| Bodhrán | 22,9 cm | 2020 N/m | 88, 149, 206, 223 Hz | 2,2 kHz |
| Tar | 20 cm | 2230 N/m | 108, 182, 250, 271 Hz | 2,6 kHz |
| Riq | 10,8 cm | 2920 N/m | 300, 503, 691, 747 Hz | 5,8 kHz |

Die Luftlast (2 ρ_Luft a / j pro Fläche) ist bei dem leichten, großen Fell so schwer wie die Haut selbst und spreizt die Reihe auf 1 : 1,70 : 2,34 : 2,53.

**Dipol.** Ohne Korpus strahlen Vorder- und Rückseite des Fells gegenphasig ab. Unterhalb von ka ≈ 1 heben sie sich teilweise auf, die achsensymmetrischen Moden bekommen den Faktor ka / √(1 + (ka)²). Für den Grundton des Bodhrán ist ka = 0,37, er kommt also mit etwa einem Drittel seiner Stärke heraus. Das gibt den weichen, wenig dröhnenden Bass der Rahmentrommel.

**Drückende Hand.** Die Hand liegt hinter dem Fell gegenüber der Schlagstelle (Bodhrán bei 0,6 des Radius, Tar bei 0,65). Sie dehnt das Fell und erhöht die Spannung um den Faktor 1 + k p mit k = 0,55 (Bodhrán) und 0,45 (Tar), und sie dämpft wie ein Dämpfer mit c p (5 bzw. 4 N s/m) an ihrer Stelle:

    f → f √(1 + k p(t)),   α → α + c p(t) φ(r_Hand)² / (2M).

Bei `press` 1 liegt der Bodhrán damit vier Halbtöne höher (88 → 110 Hz) und klingt kürzer. `bend` ändert den Druck während des Klangs in einer weichen Kurve über etwa 0,35 s, bei positivem Wert drückt die Hand nach (der Ton steigt), bei negativem startet sie gedrückt und lässt los (der Ton fällt). Mit `bend` 1 steigt der Grundton des Bodhrán von 88 auf 110 Hz.

**Spannung beim Schlag.** Das lockere Fell dehnt sich bei einem kräftigen Schlag stärker als ein straffes. Der Faktor nach Kirchhoff und Carrier ist g = 3 (Bodhrán), 2,5 (Tar) und 1 (Riq).

**Schellen.** Jede Schelle ist ein kleines gewölbtes Messingbecken. Ihre Moden folgen der freien Kreisplatte, 1 : 1,73 : 2,32 : 3,9 : 4,11 : 6,3 : 6,7, mit der tiefsten zwischen 2 und 2,6 kHz, für jede Schelle etwas anders. Der Schlag wirft die Schellen eines Paars auseinander, sie prallen wieder zusammen, jeder Zusammenstoß ist um den Faktor e = 0,5 bis 0,65 kürzer und schwächer als der vorige:

    t_k+1 = t_k + Δ e^k,   A_k+1 = e A_k.

Jeder Stoß gibt beiden Schellen eines Paars einen Impuls, der Kontakt von etwa 40 µs dämpft die obersten Moden. Dazu kommt ein kurzes Zischen über 5,5 kHz. Weil die Schellen aneinanderliegen, klingen sie schnell ab (η = 0,006 plus ein Anteil, der mit der Frequenz wächst). `riq-shake` schüttelt den Rahmen zweimal hin und her, ohne das Fell zu schlagen.

## Schläge

| Stimme | Schlag | Kontakt |
| --- | --- | --- |
| `bodhran-down` | Tipper abwärts bei 0,55 des Radius | Holz, 20 g, 0,35 ms, 7 m/s |
| `bodhran-up` | anderes Ende aufwärts, etwas schwächer | 17 g, 0,4 ms |
| `bodhran-triplet` | ab, auf, ab im Abstand von 55 bis 65 ms | |
| `bodhran-rim` | Tipper auf den Holzreifen (Biegemoden eines Rings aus Buche, 8 mm) | 0,3 ms |
| `tar-dum` | Finger und Handfläche bei 0,3 | 80 g, 1,2 ms |
| `tar-tek` | Ringfinger am Rand (0,92) | 8 g, 0,3 ms |
| `tar-slap` | flache Finger bei 0,6, bleiben liegen | 12 g, 0,3 ms, Knall um 2,2 kHz |
| `riq-dum` | Finger bei 0,25, mit Schellen | 20 g, 0,6 ms |
| `riq-tek` | Finger am Rand, mit Schellen | 6 g, 0,25 ms |
| `riq-shake` | nur die Schellen | |

## Pegel

Feste Verstärkung pro Schlag: Der lauteste von sechs Seeds über `press` 0 und 1, `bend` −1 und 1 und `jingles` 1 erreicht bei velocity 1 etwa −3 dBFS, der Aufwärtsschlag und die geschüttelten Schellen −4, der Rahmenschlag −6 dBFS. Eine Sicherheitsgrenze bei −0,5 dBFS greift nur, falls ein Schlag darüber käme.

## Messwerte

Sweep über alle zehn Schläge, acht Einstellungen von `press`, `bend` und `jingles`, velocity 0,02, 0,3, 0,7 und 1, Seeds 1, 2, 7 und 1,5 (1280 Anschläge):

| Größe | Wert |
| --- | --- |
| lautester Anschlag | −3,0 dBFS |
| leisester Anschlag (velocity 0,02) | −52 dBFS |
| NaN oder Infinity | 0 |
| erstes und letztes Sample ungleich 0 | 0 |
| Gleichanteil | höchstens 0,04 % des Spitzenwerts |
| größter Sprung von Sample zu Sample | 0,57 (Triole mit Tipper) |
| Länge | 0,25 s (Riq) bis 1,6 s (Bodhrán) |
| Rechenzeit | 8 bis 50 ms pro Schlag |

Das Hörbeispiel ist 37 s lang, auf −3,0 dBFS Spitzenpegel normiert, sein Effektivwert liegt bei −28,2 dBFS.

## Quellen

- T. D. Rossing (2000): Science of Percussion Instruments. Rahmentrommeln, Schellen.
- N. H. Fletcher, T. D. Rossing (1998): The Physics of Musical Instruments. Schwingungen freier Kreisplatten.
