# E-Gitarre Dur-Akkorde (DI)

Aufgenommene Dur-Akkorde einer Stratocaster-artigen E-Gitarre mit Single-Coil-Tonabnehmern, eingespielt von
robohymn und direkt ins Pult aufgenommen (DI), also ohne Verstärker. Gedacht für Indie-Rock wie The Strokes
oder Arctic Monkeys: Mit Verstärker, Crunch oder leichter Verzerrung im Effektweg klingt die Gitarre erst richtig,
trocken klingt sie dünn und clean.

Dateien:

- `instruments/strat-chords-major.mjs`: das Instrument (`meta`, `render`)
- `instruments/sampled/maps/strat-chords-major.mjs`: Zonenkarte (erzeugt)
- `samples/strat-chords-major/`: die Aufnahmen mit README und Lizenz
- `scripts/sample-defs/pop.mjs`: Auswahl und Bearbeitung, `ui/libraries/pop.mjs`: Quelle und Lizenz

## So spielt man es

Eine Note ist ein ganzer Akkord, die Tonhöhe ist der **Grundton**: F2 (41) spielt F,
A2 (45) spielt A, C3 (48) spielt C. Für Moll-Akkorde gibt es `strat-chords-minor`, ein Song mit Dur und Moll braucht beide Spuren.

| Velocity | Anschlag |
| --- | --- |
| unter etwa 0,28 | mittelschneller Anschlag, die Saiten sind einzeln hörbar |
| etwa 0,28 bis 0,62 | schneller Anschlag |
| ab etwa 0,62 | kurzer, abgestoppter Schlag ohne Ausklang |

Für treibende Achtel wie bei The Strokes: schneller Anschlag auf jeder Achtel, kurze Notenlängen, Akzente mit
dem kurzen Schlag. Die Notenlänge bestimmt, wie lange der Akkord klingt.

## Auswahl

Aufgenommen sind zwölf Grundtöne von F2 bis E3. Verwendet wird jeder zweite (F, G, A, H, C#, D#), die übrigen
werden um einen Halbton umgestimmt. Spielbar ist D2 bis G#3 (MIDI 38 bis 56). Die langsamste Anschlagsart der
Vorlage ist weggelassen, weil höchstens drei Stufen pro Ton gehen. Töne sind auf 2,8 Sekunden gekürzt.

## Quelle

„strat major chords, variable strum“ von robohymn,
https://files.renoise.com/forum/downloads/Instruments/Robohymn-strat_major_chords,_variable_strum/,
laut LICENSE.txt und Beschreibung im Ordner „CC0, Public Domain“
([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Die Namensnennung erfolgt freiwillig.
Die Renoise-Instrumentdatei (XRNI) ist ein Zip-Archiv mit FLAC-Dateien, das Build-Skript entpackt es.
Bearbeitet: nach 44,1 kHz/16 Bit Mono gewandelt, gekürzt mit Ausblende, Pegel angeglichen.
Neu aufbereiten: `node scripts/build-samples.mjs strat-chords-major`.
