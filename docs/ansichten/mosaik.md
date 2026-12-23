[Dokumentation](../README.md) › Ansichten › Mosaik

# Mosaik

Hier setzt man Kacheln und Bänder aus der [Parkettierung](parkettierung.md) zu einem Mosaik zusammen, legt fest, wie
es sich wiederholt (den **Rapport**), und wie die Bänder sich kreuzen (die **Flechtung**). Schritt für Schritt im
Beispiel [Vom Zirkel zum Mosaik](../beispiele/vom-zirkel-zum-mosaik.md#mosaik).

![Die Ansicht Mosaik: ein Sechseck mit zwei geflochtenen Dreiecksbändern und seinem Rapport](../bilder/zirkel-13-geflochten.jpg)

*Ein Sechseck und zwei Dreiecke als Bänder, der Rapport als Raute (violett gestrichelt) und ringsum seine Kopien, blasser.*

## Bibliothek

Rechts oben liegen die Stücke, aus denen das Mosaik entsteht. Hinein kommen sie mit »Datei → Kacheln und Bänder der
Parkettierung übernehmen« oder »Kacheln und Bänder laden …« (auch mehrere `.tile.svg` und `.band.svg`, oder
hineinziehen). Von dort zieht man sie ins Bild, so oft man will.

## Werkzeuge

| Werkzeug | Taste | was es tut |
|---|---|---|
| **Auswahl** | V | Stücke auswählen (Klick, Shift-Klick, ⌘A) und ziehen. R dreht um 15° (Shift+R zurück), S spiegelt, ⌘D verdoppelt, Entf löscht. Ein Klick auf eine Kreuzung legt dort das andere Band oben. |
| **Rapport** | T | drei Punkte anklicken: den Ursprung und die Enden zweier Verschiebungen, um die sich das Mosaik wiederholt. Danach passt man den Rapport im selben Werkzeug ein. |

### Einrasten

Kommt ein Stück beim Ziehen mit einer Ecke einer Ecke des Mosaiks nahe, rastet es exakt ein; verläuft dort eine Kante
(oder die Tangente eines Bogens) bis auf 8° wie eine Kante des anderen, wird es genau daran ausgerichtet. Kommen
mehrere Ecken oder lose Bandenden zugleich passenden Ecken nahe – auch denen der Kopien des Rapports –, rasten alle
zusammen ein: Das Stück wird als Ganzes so gedreht und verschoben, dass sie aufeinanderliegen. Ein Paar, das nicht zu
den anderen passt, bleibt aussen vor.

### Bänder und Flechtung

Erst hier werden aus Bandlinien **Bänder**: Linien, deren Enden genau aneinanderliegen, auch über den Rapport hinweg,
verbinden sich zu Strängen. Treffen an einer Stelle mehr als zwei Enden zusammen, geht ein Strang dort am geradesten
weiter, so dass sich die Stränge kreuzen statt abzubiegen.

An jeder Kreuzung liegt ein Band oben. Ohne Entscheidung gilt eine feste Grundregel; ein Klick auf eine Kreuzung legt
das andere oben, an allen ihren Kopien. **Abwechselnd flechten** schlägt eine Flechtung vor, bei der entlang jedes
Bandes oben und unten abwechseln; Klicks ändern sie danach.

### Rapport

Der Rapport ist ein Parallelogramm, dessen Kopien, nur verschoben, die Ebene füllen. Seine Kopien erscheinen ringsum
blasser (»Ansicht → Kopien des Rapports«). Sie sind nur Bilder der Zelle: Bearbeitet wird das Original, Kreuzungen
dreht man in der Zelle um.

- Die drei Punkte rasten an Ecken ein, die Enden der Verschiebungen auch dort, wo die Kopie eine Ecke genau auf eine
  Ecke des Mosaiks legt; sonst (und mit Alt) liegen sie frei. Sie müssen nicht auf dem Motiv liegen.
- **Einpassen:** Ecken (violette Punkte) ziehen, oder eine Seite – sie verschiebt sich parallel und rastet ein, wo sie
  durch eine Ecke oder ein Bandende geht. Eine gezogene Ecke rastet an Ecken ein, sonst dort, wo eine Seite durch ein
  loses Bandende läuft, oder auf einer geraden Kachelkante; diese Hilfslinien erscheinen gestrichelt orange.
- **Die Naht** zeigt, ob der Rapport stimmt: Jedes lose Ende eines Bandes ist grün markiert, wenn dort das Ende einer
  Kopie liegt und das Band weitergeht, sonst rot. Die Statuszeile zählt sie.

## Seitenleiste

- **Bibliothek** – die Stücke zum Hineinziehen.
- **Bänder** – Farbe der Bänder und ihrer Ränder (∅: keine), Breite, Breite des Randes; der Stand der Flechtung und
  »Abwechselnd flechten«.
- **Rapport** – die Längen seiner Verschiebungen.

## Menüs

| Menü | Eintrag | |
|---|---|---|
| Datei | Neu | |
| | Mosaik öffnen …, Mosaik speichern … (⌘S) | `.mosaic.svg` mit Bibliothek und Rapport ([Format](../dateiformate.md#mosaik-mosaicsvg)) |
| | Kacheln und Bänder der Parkettierung übernehmen | in die Bibliothek |
| | Bibliothek leeren | |
| | Kacheln und Bänder laden … | `.tile.svg`, `.band.svg`, auch mehrere |
| | Rapport als SVG/PNG exportieren … | die Wiederholung, auf die Zelle des Rapports zugeschnitten – bei rechteckigem Rapport eine nahtlose Kachel |
| | Mosaik als SVG/PNG exportieren … | das Mosaik, wie es ist |
| Bearbeiten | Rückgängig, Wiederholen, Alle auswählen, Auswahl löschen, Verdoppeln | |
| | Rapport löschen | |
| Ansicht | Einpassen, Kopien des Rapports | |
