# Dokumentation

tiler bestimmt die Symmetrie von Mustern, zeigt sie als räumlichen Körper und macht daraus neue Ornamente – von der
Konstruktion mit Zirkel und Lineal bis zum geflochtenen Mosaik. Diese Seiten beschreiben, was tiler kann und wie.

**Ausprobieren:** https://linusmeienberg.github.io/tiler/ · im Programm führt das Menü **Hilfe** hierher und zur
Seite der Ansicht, in der man gerade ist.

## Die Ansichten

tiler hat fünf Ansichten, umschaltbar oben in der Mitte. Jede gibt als Datei aus, was die nächste braucht.

| Ansicht | wofür |
|---|---|
| [Konstruktion](ansichten/konstruktion.md) | Muster mit Zirkel und Lineal konstruieren |
| [Symmetrie](ansichten/symmetrie.md) | in einem Bild Symmetrieelemente einzeichnen, Symmetriegruppe und Orbifold bestimmen |
| [Orbifold](ansichten/orbifold.md) | den Orbifold als Körper in 3D ansehen und bemalen |
| [Parkettierung](ansichten/parkettierung.md) | den Orbifold über die Ebene ausbreiten, darauf Kacheln und Bandlinien zeichnen |
| [Mosaik](ansichten/mosaik.md) | Kacheln und Bänder zum Mosaik zusammensetzen, Rapport und Flechtung festlegen |

Was alle Ansichten gemeinsam haben, steht unter [Bedienung](bedienung.md): Menüs, Werkzeuge, Tasten, Speichern.

## Beispiele zum Nachmachen

1. [Die Symmetrie eines Musters bestimmen](beispiele/symmetrie-eines-musters.md) – ein Muster des Beispielblatts,
   seine Gruppe 4\*2 und sein Orbifold.
2. [Vom Zirkel zum Mosaik](beispiele/vom-zirkel-zum-mosaik.md) – ein Sechseck konstruieren, seine Symmetrie \*632
   bestimmen, Kachel und Bänder zeichnen und daraus ein geflochtenes Mosaik machen: alle fünf Ansichten
   nacheinander.
3. [Einen Orbifold bemalen](beispiele/orbifold-bemalen.md) – ohne Vorlage: eine Gruppe wählen, auf den Körper malen,
   das Muster ansehen.

## Begriffe

Kurz erklärt, und wie tiler sie verwendet:

- [Euklidische Konstruktionen](konzepte/euklidische-konstruktionen.md) – Zirkel und Lineal, Konstruktionsschritte,
  freie und abhängige Punkte
- [Symmetrieelemente](konzepte/symmetrieelemente.md) – Verschiebung, Drehzentrum, Spiegelachse, Gleitachse
- [Symmetriegruppen](konzepte/symmetriegruppen.md) – die 17 Ornamentgruppen und ihre Namen
- [Orbifold](konzepte/orbifold.md) – das kleinste Stück, aus dem sich das Muster ergibt, als Fläche und als Körper

## Dateien

tiler speichert alles als SVG-Zeichnung, die jedes Grafikprogramm zeigt, mit den genauen Daten als JSON darin:
[Dateiformate](dateiformate.md). Beispiele jeder Art liegen in [dateien/](dateien/).

## Für Entwickler

[Entwicklung](entwicklung.md): Aufbau des Codes, Tests, und wie die Bilder dieser Dokumentation entstehen.
