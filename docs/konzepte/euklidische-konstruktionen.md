[Dokumentation](../README.md) › Begriffe › Euklidische Konstruktionen

# Euklidische Konstruktionen

Eine euklidische Konstruktion verwendet nur zwei Werkzeuge:

- das **Lineal**, ohne Masseinteilung: Es zieht die Gerade durch zwei Punkte, die man schon hat;
- den **Zirkel**: Er zieht den Kreis um einen Punkt durch einen anderen.

Neue Punkte entstehen nur als **Schnittpunkte** von Geraden und Kreisen. Messen, Schätzen oder »ungefähr da« gibt es
nicht. Was so entsteht, ist exakt: Der Mittelpunkt einer Strecke, das regelmässige Sechseck, das Dreieck mit gleichen
Seiten. Traditionelle Ornamente – islamische Sternmuster, gotisches Masswerk – sind so entworfen.

## Wie tiler das umsetzt

Eine Konstruktion ist in tiler eine **Liste von Schritten**, nicht eine Zeichnung. Jeder Schritt sagt, woraus sein
Element entsteht:

| Schritt | entsteht aus |
|---|---|
| freier Punkt | nichts – seine Lage ist frei |
| Gerade | zwei Punkten |
| Kreis | einem Mittelpunkt und einem Punkt auf dem Kreis |
| Schnittpunkt | zwei Geraden oder Kreisen, und welcher der (bis zu zwei) Schnittpunkte |

Nur die freien Punkte haben eine Lage, die man setzt. Alles andere rechnet tiler aus ihnen aus. Zieht man einen freien
Punkt, wird die ganze Konstruktion neu berechnet: Aus dem Sechseck wird ein grösseres Sechseck, nie ein schiefes.
Darum zieht das [Lineal](../ansichten/konstruktion.md) auch nur Geraden ohne Ende: Eine Strecke von A nach B wäre eine
Messung, keine Konstruktion.

Die Schritte bilden einen **Graphen**: Jedes Element zeigt auf die, aus denen es entsteht. Die Ansicht Konstruktion
zeigt ihn rechts, und die Farben der Zeichnung folgen bei offenem Graphen der Tiefe, in der ein Element entsteht.
Daraus folgen die Aktionen der Auswahl:

- **Löschen** nimmt ein Element mit allem, was darauf aufbaut.
- **Herauslösen** macht aus abhängigen Punkten wieder freie, an derselben Stelle.
- **Anbinden** macht umgekehrt einen freien Punkt abhängig: Er wird zum Schnittpunkt.

**Gruppen** fassen Schritte zusammen, etwa alle Hilfslinien. Eine Gruppe ist zugleich eine wiederverwendbare
Konstruktion: Ihre Eingänge sind die Punkte, auf denen sie aufbaut, und **Anwenden** baut sie an anderen Punkten noch
einmal. So wird aus der Gruppe »Mittelsenkrechte« ein eigenes Werkzeug.

## Warum Konstruktionen in tiler wichtig sind

Weil jedes Element exakt ist, kann man sich in den anderen Ansichten darauf verlassen:

- In der [Symmetrie](../ansichten/symmetrie.md) rasten Drehzentren und Spiegel genau an konstruierten Punkten und
  Geraden ein und gelten dann als **verankert**: Der Orbifold richtet sich genau nach ihnen.
- In der [Parkettierung](../ansichten/parkettierung.md) rasten die Ecken von Kacheln und Bändern an allen
  Schnittpunkten der Konstruktion ein, so genau, wie tiler sie berechnet – in jeder Kopie des Musters.

Ein Beispiel von Anfang bis Ende: [Vom Zirkel zum Mosaik](../beispiele/vom-zirkel-zum-mosaik.md). Wie die
Konstruktion gespeichert wird: [Dateiformate](../dateiformate.md#konstruktion-constructionsvg).
