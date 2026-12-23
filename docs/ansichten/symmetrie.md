[Dokumentation](../README.md) › Ansichten › Symmetrie

# Symmetrie

Hier bestimmt man die Symmetrie eines Bildes: Man zeichnet die
[Symmetrieelemente](../konzepte/symmetrieelemente.md) ein, die man sieht, wählt die
[Symmetriegruppe](../konzepte/symmetriegruppen.md) und legt deren [Orbifold](../konzepte/orbifold.md) auf die
Elemente. tiler passt ihn dann genau ein und schneidet das Motiv aus. Schritt für Schritt im Beispiel
[Die Symmetrie eines Musters bestimmen](../beispiele/symmetrie-eines-musters.md).

![Die Ansicht Symmetrie: das Muster p4g mit eingepasstem Orbifold 4*2](../bilder/muster-8-eingepasst.jpg)

*Das Muster p4g des Beispielblatts: ein 4-Zentrum, zwei 2-Zentren und ein Spiegel eingezeichnet, der Orbifold von
4\*2 darauf eingepasst. Rechts der ausgeschnittene Orbifold und die Gruppentabelle.*

## Was man laden kann

- **ein Foto** (»Datei → Bild öffnen …«, ⌘O, oder hineinziehen),
- **eine Vektorgrafik (SVG).** tiler liest ihre Ecken und geraden Kanten; die Werkzeuge rasten darauf ein,
- **eine Konstruktion** (`.construction.svg`, oder »Datei → Symmetrie bestimmen« in der
  [Konstruktion](konstruktion.md)). Eingerastet wird an der Konstruktion selbst: an ihren Punkten, auch
  Schnittpunkten, an Kreismittelpunkten und an ihren Geraden ohne Ende. Ausgeblendetes rastet nicht ein.
- **Beispiele** aus dem gleichnamigen Menü: »Die 17 Ornamentgruppen«, ein Blatt mit einem Muster je Gruppe, und
  Fotos von Fliesenmosaiken der Alhambra.

Ein anderes Bild beginnt ohne die Elemente und die Gruppe des vorigen (⌘Z holt sie zurück).

## Werkzeuge

| Werkzeug | Taste | was man einzeichnet |
|---|---|---|
| **Auswahl** | V | Elemente auswählen (Klick, Shift-Klick, Rechteck aufziehen; noch einmal an dieselbe Stelle klicken nimmt das Element darunter) und an ihren Griffen verschieben. **Die Auswahl bestimmt den Orbifold.** |
| **Verschiebung** | T | von einem Punkt zu einem gleichwertigen ziehen, der nur durch Verschieben entsteht |
| **Drehzentrum** | D | auf den Punkt klicken, um den sich das Muster drehen lässt; die Tasten 2, 3, 4, 6 wählen die Ordnung |
| **Spiegelachse** | S | entlang der Linie ziehen, an der das Muster gespiegelt ist |
| **Gleitachse** | G | entlang der Achse einer Gleitspiegelung ziehen, vom Start- zum Endpunkt; die Länge ist der Gleitvektor |
| Am SVG einrasten | E | an den Ecken und Kanten einer Vektorgrafik bzw. an der Konstruktion einrasten; Alt kehrt es vorübergehend um |

**Platzierungshilfe.** Während man ein Element setzt, legt tiler das Bild um das Element gedreht, gespiegelt bzw.
verschoben in einem weichen Fenster darüber: Stimmt die Lage, bleibt das Bild scharf, sonst entsteht ein Doppelbild.
»Ansicht → Platzierungshilfe« wählt stattdessen die Abweichung (dunkel, wo es stimmt) oder schaltet sie ab.

**Verankerte Elemente.** Ein Element, das an einer Ecke, Kante oder an der Konstruktion eingerastet ist, ist
verankert (kleines Quadrat statt Griff). Seine Lage gilt als exakt: Es wird weder von Hand noch beim Einpassen
verschoben, und der Orbifold richtet sich genau danach.

## Gruppe wählen und zuordnen

![Während ein Buchstabe gezogen wird, ist ausgegraut, worauf er nicht passt](../bilder/muster-7-ziehen.jpg)

1. **Auswählen.** Mit der Auswahl die Elemente wählen, die den Orbifold festlegen sollen (oder ⌘A für alle). Die
   Gruppentabelle rechts blasst alle Gruppen aus, die diese Elemente nicht haben können; der Tooltip sagt, warum. Ein
   Drehzentrum auf einer ausgewählten Spiegelachse zählt als Spiegelecke. Bleibt eine Gruppe übrig, ist sie gewählt.
2. **Gruppe wählen.** Ein Klick in der Tabelle legt den Orbifold der Gruppe ins Bild, zunächst in die Mitte der
   Ansicht. Seine Ecken tragen grosse Buchstaben (A, B …: Drehzentren), seine Kanten kleine (a, b …: Spiegel; bei
   verklebten Kanten ein Pfeil für die Gleitspiegelung oder Verschiebung, die sie verklebt). Am Griff ⊕ in seiner Mitte
   lässt er sich verschieben.
3. **Buchstaben auf Elemente ziehen.** Solange man einen Buchstaben zieht, ist alles ausgegraut, worauf er nicht
   passt; nur auf ein passendes Element lässt er sich legen. Zugeordnete Buchstaben sind grün und nennen ihr Element
   (»B → r₂«). Was eindeutig ist, ordnet tiler selbst zu; geraten wird nichts. Ins Leere gezogen hebt ein Buchstabe
   seine Zuordnung auf.
4. **Eingepasst.** Sobald die Zuordnung den Orbifold festlegt, liegt er genau auf den Elementen. Die Elemente werden
   dabei auf die exakte Lage korrigiert, Gruppe und ausgeschnittenes Motiv werden der Orbifold – zu sehen rechts oben
   und in den Ansichten [Orbifold](orbifold.md) und [Parkettierung](parkettierung.md).

Mit dem ersten zugeordneten Buchstaben sind Gruppe und Zuordnung fest: Danach lässt sich die Auswahl frei ändern,
etwa um ein Element zu verschieben, ohne die Einpassung zu verlieren. Was noch fehlt, steht kurz unter der Tabelle
(»Ohne Buchstaben: r₃.«, »Es fehlt noch: B oder D.«). Widerspricht sich die Zuordnung, ist das betroffene Element im
Bild rot markiert. **Gruppenwahl aufheben** beginnt die Zuordnung neu.

Eingepasst wird mit einer Ähnlichkeitsabbildung, bei Gruppen, deren Form es erlaubt, auch gestreckt oder schief
– immer so, dass die Gruppe erhalten bleibt.

## Prüfen

Im Menü **Ansicht**:

- **Bild: aus dem Orbifold** setzt das Bild nur aus dem Inhalt des eingepassten Orbifolds neu zusammen.
- **Bild: Abweichung** zeigt rot, wo das vom Original abweicht, und nennt die mittlere Abweichung im Vergleich mit
  dem gegen sich selbst verschobenen Bild. Die Zahl gilt für das ganze Bild: Auf dem Beispielblatt sind auch die
  anderen Muster rot.

## Seitenleiste

- **Orbifold** – der aktuelle Orbifold, flach, mit Gruppe, Herkunft (etwa »aus der Symmetrie« oder »gewählt«) und ob er Inhalt hat (Motiv oder Malerei).
- **Gruppentabelle** – die 17 Gruppen in [Conway-Notation](../konzepte/symmetriegruppen.md#conway-notation).
  Spalten nach der höchsten Drehordnung (1, 2, 3, 4, 6); oben die Gruppen ohne Spiegel (in der zweiten Zeile die mit Gleitspiegelungen), unten die mit Spiegeln. Die
  gewählte ist blau. Ohne Bild wählt ein Klick einfach die Gruppe: Es entsteht ein leerer Orbifold zum
  [Bemalen](../beispiele/orbifold-bemalen.md).
- darunter, was noch fehlt, und »Gruppenwahl aufheben«.

## Menüs

| Menü | Eintrag | |
|---|---|---|
| Datei | Neu | leerer Arbeitsbereich ohne Bild, Elemente und Orbifold |
| | Bild öffnen … (⌘O) | Foto, SVG oder Konstruktion |
| | Orbifold öffnen …, Orbifold speichern … (⌘S) | `.orbifold.svg` ([Format](../dateiformate.md#orbifold-orbifoldsvg)) |
| Bearbeiten | Rückgängig, Alle auswählen, Auswahl löschen | |
| | Alle Elemente löschen | von vorn beginnen |
| Beispiele | Die 17 Ornamentgruppen, Alhambra … | Beispielbilder; »Bildnachweise« nennt Urheber und Lizenzen |
| Ansicht | Einpassen | |
| | Bild: Original / aus dem Orbifold / Abweichung | siehe [Prüfen](#prüfen) |
| | Platzierungshilfe: Überblenden / Abweichung / aus | |
| | Gruppen der Konstruktion, Namen der Punkte | nur bei einer Konstruktion als Bild: was von ihr gezeigt wird (ändert nur das CSS im Bild) |
