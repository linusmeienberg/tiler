# Ansichten und ihre Schnittstellen

Stand: 22.12.2026. Jede Ansicht hat eine Aufgabe. Was sie tut, ergibt sich aus dem, was sie lädt und ausgibt. Alle
Austauschformate sind SVG-Zeichnungen mit den Daten als JSON in `<metadata>`, nach dem Vorbild der Konstruktion.
Alte Dateien müssen nicht lesbar bleiben.

| Ansicht | Aufgabe | lädt | gibt aus |
|---|---|---|---|
| Konstruktion | euklidische Konstruktion von Mustern | `.construction.svg` | `.construction.svg` |
| Symmetrie | Symmetrieelemente einzeichnen, Symmetriegruppe und Orbifold bestimmen | Konstruktion, Vektor- oder Rastergrafik | `.orbifold.svg` |
| Orbifold | den Orbifold als Fläche in 3D ansehen und verändern (bemalen) | `.orbifold.svg` | `.orbifold.svg` |
| Parkettierung | den Orbifold über die Ebene ausbreiten, darauf Kacheln und Bänder definieren | `.orbifold.svg` | `.tile.svg`, `.band.svg` |
| Mosaik | Kacheln und Bänder zusammenfügen, den Rapport definieren | `.tile.svg`, `.band.svg` | `.mosaic.svg`; Rapport und Mosaik als SVG oder PNG |

## Begriffe

- **Orbifold**: Symmetriegruppe (als Patch mit Verklebung), **Motiv** (Bild des Fundamentalbereichs) und Malerei.
- **Kachel**: eine geschlossene, exakt definierte Kontur aus Strecken und Kreisbögen mit Farbe und Linie. Kacheln
  definiert der Nutzer in der Parkettierung; sie dürfen über mehrere Kopien des Orbifolds gehen. Ob sie zusammenpassen,
  prüft tiler nicht (das zeigt sich im Mosaik). Eine Datei enthält einen Kachelsatz, gut gegliedert.
- **Zusammengesetzte Kachel / zusammengesetztes Band**: Kacheln (Bandlinien) samt ausgewählten Bildern unter der
  Symmetriegruppe der Parkettierung, als ein Stück. Kacheln werden nicht von selbst über die Ebene ausgebreitet, weil sie
  über mehrere Kopien des Orbifolds reichen und sich dann überschneiden können; welche Bilder zusammengehören, wählt der
  Nutzer. Im Mosaik werden sie als eines platziert.
- **Band**: in der Parkettierung eine flache Bandlinie aus Strecken und Bögen, offen oder geschlossen; im Mosaik
  werden aneinanderliegende Linien zu Strängen mit Breite, Aussehen und Flechtung an den Kreuzungen.
- **Rapport**: die kleinste nahtlose Wiederholung im Mosaik.

Die Konstruktion hat keine Kacheln mehr: Flächen zu bilden und zu färben ist Aufgabe der Parkettierung.

## Reihenfolge

0. Umbau ohne neue Funktion: Ansichten umbenennen, Kachel aus der Konstruktion, `.orbifold.svg`, Pinsel nur noch in
   der Ansicht Orbifold, Gruppenwahl in der Symmetrie. (erledigt)
1. Parkettierung: Kachelwerkzeug auf dem ausgebreiteten Orbifold mit Einrasten an Motiv und Orbifold-Kanten, Farben,
   Export als `.tile.svg`. (erledigt)
2. Mosaik: Kacheln laden, per Drag and Drop platzieren (mit Einrasten, drehen, spiegeln), `.mosaic.svg`, Rapport
   definieren und exportieren. (erledigt)
3. Bänder: in der Parkettierung flache Bandlinien (`.band.svg`); im Mosaik werden Linien, die exakt aneinanderliegen,
   auch über den Rapport, zu Strängen verbunden, Kreuzungen bestimmt und die Flechtung für den ganzen Rapport von Hand
   festgelegt. (erledigt)
4. Später: regelbasierte Anordnung, Farbsymmetrie.
