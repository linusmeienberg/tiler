[Dokumentation](../README.md) › Ansichten › Konstruktion

# Konstruktion

Ein Blatt für Konstruktionen mit Zirkel und Lineal. Jedes Element entsteht aus früheren; zieht man einen freien Punkt,
folgt alles, was davon abhängt. Was eine Konstruktion ist und warum tiler so streng ist, steht unter
[Euklidische Konstruktionen](../konzepte/euklidische-konstruktionen.md).

![Die Konstruktion eines Sechsecks, rechts Gruppen, Graph und Schritte](../bilder/ansicht-konstruktion.jpg)

*Die Konstruktion aus dem Beispiel [Vom Zirkel zum Mosaik](../beispiele/vom-zirkel-zum-mosaik.md), mit offenem
Graphen: Die Zeichnung trägt dann die Farben der Tiefe, in der ein Element entsteht.*

## Werkzeuge

| Werkzeug | Taste | was es tut |
|---|---|---|
| **Auswahl** | V | Elemente auswählen – Klick, Shift-Klick ergänzt, ein Rechteck aufziehen, noch einmal an dieselbe Stelle klicken nimmt das nächste Element dort – und freie Punkte ziehen. Das Rechteck nimmt Punkte und Kreise, die ganz darin liegen, und Geraden, deren beide Punkte darin liegen. |
| **Punkt** | P | einen Punkt setzen: frei, oder auf den Schnitt zweier Linien |
| **Lineal** | L | die Gerade durch zwei Punkte: zweimal klicken oder ziehen. Fehlende Punkte entstehen dabei. Das Lineal zieht nur Geraden ohne Ende, keine Strecken. |
| **Zirkel** | K | den Kreis um einen Punkt durch einen zweiten: Mittelpunkt, dann ein Punkt auf dem Kreis |
| **Schnitt** | S | zwei Geraden oder Kreise nacheinander anklicken: alle ihre Schnittpunkte entstehen |
| **Anbinden** | B | einen freien Punkt von der Konstruktion abhängig machen: den Punkt, dann einen Schnitt oder einen anderen Punkt anklicken (oder dorthin ziehen). Als Ziel kommt alles in Frage, was nicht selbst auf ihm aufbaut. |
| **Gruppieren** | G | Elemente zu einer benannten Gruppe zusammenfassen: anklicken oder einrahmen, dann benennen |
| **Anwenden** | A | eine eigene Gruppe als Konstruktion wiederverwenden: eine Kopie, die von anderen Punkten ausgeht |

Unter der **Auswahl** stehen, sobald etwas ausgewählt ist, drei Aktionen:

- **Löschen** (Entf) entfernt die Elemente und alles, was von ihnen abhängt.
- **Herauslösen** (⇧Entf) entfernt nur die Elemente selbst. Ein Schnittpunkt wird ein freier Punkt an derselben
  Stelle; bei einer Geraden oder einem Kreis werden die Schnittpunkte darauf frei. Alles Übrige bleibt, wo es ist.
- **Ausblenden** (H) teilt die Elemente der Gruppe »konstruktionshelfer« zu, die ausgeblendet ist; noch einmal H
  holt sie zurück, ⇧H zeigt oder verbirgt die ganze Gruppe. Ausgeblendetes lässt sich in der Zeichnung nicht
  treffen, im Graphen und in der Liste bleibt es blass stehen.

## Seitenleiste

- **Gruppen.** Jede Gruppe mit Häkchen (teilt ihr die Auswahl zu), Auge (blendet sie aus), Name (ein Klick wählt ihre
  Elemente aus) und »⋯« für Name, Farbe und Strichart. Ein Element kann in mehreren Gruppen sein; es ist
  ausgeblendet, wenn eine davon es ist, und hat die Farbe der untersten, die eine Farbe setzt.
- **Graph.** Pfeile von jedem Element zu dem, woraus es gebaut ist; die freien Punkte liegen unten. Ein Rechteck im
  Graphen wählt aus wie eines in der Zeichnung.
- **Schritte.** Die Konstruktion als Liste, in der Reihenfolge, in der sie entstanden ist. Klick wählt aus, Shift nimmt
  alle Zeilen bis zur angeklickten, ⌘/Strg eine einzelne.

Zeigt man auf ein Element, ist es an allen drei Orten hervorgehoben.

### Gruppen wiederverwenden

Eine eigene Gruppe ist zugleich eine Konstruktion, die man wieder anwenden kann. Ihre **Eingänge** sind die Punkte,
auf denen sie aufbaut, ohne sie selbst zu erzeugen: Die Gruppe einer Mittelsenkrechten macht aus zwei Punkten eine
Gerade. **Anwenden** (A) zeigt unter dem Werkzeug die Gruppen; man wählt eine und klickt ihre Eingänge der Reihe nach
an. Ein Klick ins Leere setzt einen freien Punkt, die Eingabetaste setzt die Kopie mit freien Punkten so ab, wie die
Vorschau sie zeigt. Was es schon gibt, entsteht nicht doppelt. Die Kopie ist danach unabhängig vom Original; eine
Gruppe darf Kopien anderer Gruppen enthalten. So baut man sich ein Repertoire auf, das mit der Konstruktion
gespeichert wird.

## Menüs

| Menü | Eintrag | |
|---|---|---|
| Datei | Neu | ein leeres Blatt (⌘Z nimmt es zurück) |
| | Konstruktion öffnen … (⌘O) | eine `.construction.svg` öffnen |
| | Konstruktion speichern … (⌘S) | als `.construction.svg` speichern ([Format](../dateiformate.md#konstruktion-constructionsvg)) |
| | Symmetrie bestimmen | die Konstruktion als Bild in die Ansicht [Symmetrie](symmetrie.md) geben |
| Bearbeiten | Rückgängig, Wiederholen | |
| | Elemente löschen, herauslösen, aus- oder einblenden | wie die Aktionen unter der Auswahl |
| | Alle auswählen (⌘A) | |
| Ansicht | Einpassen (F) | die ganze Konstruktion in die Ansicht holen |
| | Namen der Punkte (N) | zeigen oder verbergen; in der Datei als `.name { display: none }` |

## Weiter

Eine Konstruktion ist oft die Vorlage für ein Muster: **Datei → Symmetrie bestimmen** gibt sie an die
[Symmetrie](symmetrie.md). Dort rasten die Werkzeuge genau an ihren Punkten, Kreismittelpunkten und Geraden ein,
so wie tiler sie berechnet – auch an Schnittpunkten, die keinen Namen haben.
