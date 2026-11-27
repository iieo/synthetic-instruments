# Horn

Physikalisches Modell eines Waldhorns mit F-Seite, B-Seite und hoher F-Seite, komplett aus Gleichungen berechnet. Es gibt keine Samples, keine gemessenen Impulsantworten und keine Soundfont-Daten. Der Ton entsteht aus der Rückkopplung zwischen den Lippen, die als Ventil vor dem Mundstück schwingen, und den Druckwellen in der langen, engen Bohrung. Die rechte Hand im Schalltrichter ist als Filter auf der Abstrahlung nachgebildet, beim gestopften Horn auch als geänderte Reflexion im Trichter.

Dateien:

- `instruments/french-horn.mjs`: das Instrument (`meta`, `render`)
- `instruments/french-horn/lips.mjs`: die Lippen-Bohrungs-Stimme, die auch Flügelhorn und Alphorn verwenden, dazu Eingabeprüfung und Tabellenzugriff
- `instruments/french-horn/presets.mjs`: Griffwahl und Daten der drei Presets
- `instruments/french-horn/tuning.mjs`: gemessene Stimmkorrektur (erzeugt)
- `instruments/french-horn/calibrate.mjs` und `calib.mjs`: messen die Stimmung und schreiben `tuning.mjs`
- `demos/french-horn.mjs`: Hornruf in F-Dur, schreibt `out/french-horn.wav`

Filter, Verzögerungsleitung, Dezimierung und die nichtlineare Ausbreitung kommen aus `instruments/trumpet/dsp.mjs` und `instruments/trumpet/bore.mjs`, der Raum der Demo aus `instruments/trumpet/room.mjs`.

## Aufruf

```js
import { render, meta } from './instruments/french-horn.mjs';
// meta = { name: 'French Horn', range: [35, 77], presets: ['open', 'stopped', 'cuivre'] }
const y = render({
  midi: 53,          // klingende Tonhöhe, H1 bis F5
  velocity: 0.8,     // 0..1 oder [start, ende] für Crescendo und Diminuendo
  duration: 1,       // Sekunden bis zum Absetzen, der Ausklang kommt dazu
  seed: 1,           // Zufallsdrift von Druck und Lippe, deterministisch
  preset: 'open',    // 'open', 'stopped' oder 'cuivre'
  vibrato: undefined,// ohne Angabe kein Vibrato, sonst Tiefe 0 bis 2
  tongue: true,      // true, false (Atemanstoß) oder 0..1
}); // Float64Array, mono, 48 kHz
```

| Parameter | Bereich | Standard | Bedeutung |
|---|---|---|---|
| `midi` | 35 bis 77, auch gebrochen | 53 | klingende Tonhöhe |
| `velocity` | 0,05 bis 1 oder Paar | 0,8 | Blasdruck |
| `duration` | 0,02 bis 30 s | 1 | Dauer bis zum Absetzen |
| `seed` | beliebige Zahl | 1 | Zufallsdrift, gleiche Argumente ergeben dasselbe Signal |
| `preset` | `open`, `stopped`, `cuivre` | `open` | offen, gestopft, schmetternd |
| `vibrato` | 0 bis 2 | keins | Lippenvibrato um 5 Hz |
| `tongue` | `true`, `false`, 0 bis 1 | `true` | harter Zungenstoß bis Atemanstoß |

Zahlen außerhalb der Bereiche werden begrenzt. Ist eine Zahl nicht endlich oder ein Preset unbekannt, wirft `render` einen Fehler mit dem Namen des Parameters.

## Lippen

Die Lippen sind ein gedämpfter Feder-Masse-Schwinger, den der Mundraumdruck `p_m` öffnet und der Druck im Mundstück `p` schließt:

```
y'' + (ω_l / Q_l) y' + ω_l² y = (p_m − p) / μ,    ω_l = 2π · 0,88 · f,    μ = k / ω_l²
```

Die Steifigkeit pro Fläche `k` = 2,6 MPa/m ist für alle Töne gleich, nur die mitschwingende Masse ändert sich mit der Tonhöhe. Der Fluss folgt Bernoulli durch einen Spalt von 11 mm Breite, `u = b · max(y, 0) · sign(Δp) · √(2|Δp|/ρ)`. Mit `p = 2p⁻ + Z_c u` ist das eine quadratische Gleichung in `u`, die das Modell geschlossen löst (wie bei Trompete und Tuba).

Die Güte der Lippe ist beim Horn höher als bei der Trompete: `Q_l = 7`, ab dem fünften Naturton steigt sie um 3 pro acht Naturtöne. Mit `Q_l = 5` zog die Lippe die Tonhöhe bei lauten tiefen Tönen um bis zu 90 Cent nach oben und sprang zwischen zwei Schwingungsformen hin und her. Mit 7 bleibt der Zug unter 40 Cent und ändert sich glatt mit dem Druck, so dass die Stimmtabelle ihn sauber ausgleichen kann.

## Bohrung, Schalltrichter und Griffe

Die Bohrung ist eine Verzögerungsschleife mit der Laufzeit `n / f`. Ihre Resonanzen liegen damit bei Vielfachen von `F = f / n`, wie beim Blechbläser, bei dem Mundstück und Trichter die Reihe des Zylinders zu einer fast harmonischen Reihe zusammenziehen. Der Wellenwiderstand gehört zu einem Rohr mit 6 mm Radius. Am Trichter wird unterhalb von 800 Hz reflektiert (Tiefpass zweiter Ordnung, Güte 0,6, Verlust 0,93), der Rest wird abgestrahlt. Abgestrahlt wird also das Signal am Trichter minus seinem reflektierten Teil, dazu ein Viertel des tiefen Anteils. Ein Hochpass bei `F/2` in der Schleife schwächt die Pedalresonanz.

Das Horn hat drei Seiten, jede mit drei Ventilen für 0 bis 6 Halbtöne:

| Seite | Pedalton | Rohr | Töne |
|---|---|---|---|
| F | F1 (43,7 Hz) | etwa 3,7 m | bis H3 (59) |
| B | B1 (58,3 Hz) | etwa 2,7 m | C4 bis As4 (60 bis 68) |
| hoch F | F2 (87,3 Hz) | etwa 1,9 m | ab A4 (69) |

Die Griffwahl nimmt den Naturton aus 2, 3, 4, 5, 6, 8, 9, 10, 12, der die wenigsten Halbtöne Ventilrohr braucht. Die hohe F-Seite ist eine Entscheidung für die Ansprache: Auf der B-Seite liegen die Resonanzen um F5 nur 58 Hz auseinander, und das Modell rastete dort leise oft zwischen zwei Naturtönen ein.

Vor der Rückkehr zur Lippe läuft die Welle durch acht Scheiben mit druckabhängiger Schallgeschwindigkeit, `c(p) ≈ c (1 + (γ+1)/2 · p/(ρc²))`, zusammen 1 m wirksame Länge. Laute Wellenfronten steilen sich auf, so wie Hirschberg und Kollegen es in Posaunen gemessen haben.

## Hand im Trichter und Presets

Der Schalltrichter des Horns zeigt nach hinten, die rechte Hand steckt darin. Was beim Hörer ankommt, verliert oberhalb von etwa 1,5 kHz deutlich an Pegel. Das Modell bildet das mit einem Tiefpass bei 1,5 kHz und einer leichten Anhebung bei 400 Hz auf der Abstrahlung nach.

| Preset | Trichter | Blasdruck in Pa | Nichtlineare Länge | Abstrahlung |
|---|---|---|---|---|
| `open` | 800 Hz, Verlust 0,93 | 700 + 5200 · v^2,2 | 1 m | Tiefpass 1,5 kHz, +3 dB bei 400 Hz |
| `stopped` | 1500 Hz, Verlust 0,90 | 700 + 3500 · v^2,2 | 1,2 m | Hochpass 900 Hz, +12 dB bei 3 kHz, +5 dB bei 1,8 kHz |
| `cuivre` | 800 Hz, Verlust 0,93 | 1500 + 5000 · v^2,2 | 3,5 m | Tiefpass 3,2 kHz, +4 dB bei 1,2 kHz |

Der Blasdruck steigt mit der Tonhöhe, beim offenen Horn um 2 % je Halbton über F3, gestopft um 0,8 % und schmetternd um 0,6 %.

Gestopft schiebt der Hornist die Hand ganz in den Trichter. Der Trichter strahlt dann kaum noch ab, die Bohrung reflektiert bis zu einer höheren Grenzfrequenz, und hörbar ist vor allem das, was an der Hand vorbei entweicht. Dieser Spalt bevorzugt ein Band um 3 kHz, daher der dünne, schnarrende Klang. Am echten Instrument steigt beim Stopfen die Tonhöhe um etwa einen Halbton, und der Hornist greift einen Halbton tiefer. Das Modell spielt immer die verlangte Tonhöhe, als hätte der Hornist schon umgegriffen. Weil die Abstrahlung unter 1 kHz fast nichts durchlässt, gleicht das Preset tiefe Töne mit `(f_oben / f)^0,9` aus, sonst wären sie 20 dB leiser als hohe.

Cuivré ist das forcierte, metallische Blasen. Ein höherer Grunddruck und die längere nichtlineare Strecke lassen Stoßfronten schon im Mezzoforte entstehen.

Spektraler Schwerpunkt im gehaltenen Ton, leise und laut:

| Ton | offen | gestopft | cuivré |
|---|---|---|---|
| F3 (53) | 380 / 540 Hz | 1210 / 1410 Hz | 630 / 750 Hz |
| C4 (60) | 450 / 550 Hz | 1700 / 2200 Hz | 770 / 810 Hz |
| F5 (77) | 740 / 760 Hz | 2260 / 2450 Hz | 930 / 990 Hz |

Zum Vergleich: Die Trompete liegt bei C4 mit Velocity 0,8 um 950 Hz, das offene Horn um 550 Hz.

## Anstoß, Ausklang, Stimmung

Der Zungenstoß startet die Lippe mit 1,4facher statischer Öffnung und lässt den Mundraumdruck in den ersten 30 ms um bis zu 35 % überschießen. Der Druck folgt mit einer Zeitkonstante von 12 ms (Atemanstoß 42 ms). Nach dem Absetzen fällt der Druck in 45 bis 75 ms, die geschlossenen Lippen schlucken einen Teil der zurücklaufenden Welle, und das Rohr klingt noch `0,3 s + 8/f` aus. Zeit bis zum halben Endpegel: H1 50 bis 70 ms, F3 40 bis 60 ms, ab F4 30 ms.

Das gekoppelte System spielt 5 bis 40 Cent höher als die Rohrresonanz. `calibrate.mjs` misst die Abweichung für jedes Preset, jeden Halbton und elf Anschlagstärken (Gewichtung der ersten acht Teiltöne, 32768 Punkte ab 0,6 s) und schreibt sie nach `tuning.mjs`. `render()` verkürzt Schleife und Lippenfrequenz um diesen Betrag. Wer am Modell etwas ändert, ruft `node instruments/french-horn/calibrate.mjs` dreimal auf.

## Messungen

- Tonhöhe: alle drei Presets, jeder Halbton von 35 bis 77, Velocity 0,05, 0,3, 0,6, 0,85 und 1, Seeds 1, 2,5 und 99, ohne Vibrato: größte Abweichung 2,1 Cent. Kein Ton sprang in einen anderen Naturton, und keiner zeigte Anteile bei halber oder anderthalbfacher Frequenz über −30 dB.
- Pegel: der lauteste Ton je Preset liegt bei −3 dBFS. Der größte Sprung zwischen zwei Samples ist 0,50 der Spitze, er sitzt an den Stoßfronten im Cuivré und gehört zur Wellenform. Offen liegt er unter 0,2.
- Jeder Ton beginnt und endet bei null (0,5 ms Einblendung, 6 ms Ausblendung).
- Rechenzeit: etwa 0,1 s für eine Sekunde Ton.
- Demo `out/french-horn.wav`: 24 s, Stereo mit Raum, Spitze −3 dBFS, −14,1 LUFS.

## Grenzen

- Das Mundstück mit seiner Kesselresonanz ist nicht eigens modelliert.
- Die Hand ist auf der Abstrahlung und beim Stopfen in der Reflexion ein Filter. Echtes Stopfen verschiebt die Resonanzen, im Modell bleiben sie an ihrem Platz.
- Glissandi über die Naturtöne (Lippentriller, Horn-Rips) gibt es nicht, jede Note ist ein eigener Ton.
- Leise Töne über A4 sprechen nur auf der hohen F-Seite sicher an. Ein echtes Doppelhorn ohne diese Seite spielt dort höhere Naturtöne.

## Quellen

- A. H. Benade: *Fundamentals of Musical Acoustics*. Oxford University Press, 1976. Blechbläser, Schalltrichter, Hand im Trichter.
- N. H. Fletcher, T. D. Rossing: *The Physics of Musical Instruments*, 2. Aufl., Springer, 1998, Kapitel 14.
- R. W. Pyle: Effective length of horns. J. Acoust. Soc. Am. 57(6), 1975.
- D. M. Campbell, C. Greated, A. Myers: *Musical Instruments*. Oxford University Press, 2004. Gestopftes Horn und Cuivré.
- A. Hirschberg, J. Gilbert, R. Msallam, A. P. J. Wijnands: Shock waves in trombones. J. Acoust. Soc. Am. 99(3), 1754-1758, 1996.
- S. J. Elliott, J. M. Bowsher: Regeneration in brass wind instruments. J. Sound Vib. 83(2), 181-217, 1982.
