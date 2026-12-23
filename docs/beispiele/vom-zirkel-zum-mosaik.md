[Dokumentation](../README.md) › Beispiele › Vom Zirkel zum Mosaik

# Vom Zirkel zum Mosaik

Dieses Beispiel geht durch alle fünf Ansichten: Wir **konstruieren** ein regelmässiges Sechseck mit Zirkel und Lineal,
bestimmen seine **Symmetrie** \*632, zeichnen in der **Parkettierung** eine Kachel und zwei Bänder und setzen daraus
ein geflochtenes **Mosaik** zusammen. Dauer: eine Viertelstunde. Die Dateien, die dabei entstehen, liegen in
[dateien/](../dateien/).

## Konstruktion

### 1. Die Blume aus sieben Kreisen

In der Ansicht **Konstruktion** den **Zirkel** (K) wählen.

1. Ins Leere klicken (Punkt **A**, der Mittelpunkt), dann rechts davon noch einmal (Punkt **B**): der Kreis k1 um A
   durch B.
2. Auf B klicken, dann auf A: der Kreis k2 um B durch A. Die beiden Kreise schneiden sich oben in **C**.
3. Auf C klicken – der Zirkel rastet am Schnittpunkt ein und legt ihn als Punkt an –, dann auf A: der Kreis k3.
   Er schneidet k1 in **D**.
4. So weiter um D, E, F und G: Jeder Kreis um eine Ecke durch A trifft k1 in der nächsten Ecke.

![Sieben Kreise: A, B frei, C bis G Schnittpunkte](../bilder/zirkel-1-blume.jpg)

Nur A und B sind frei (blau). Alles andere ist aus ihnen konstruiert: Zieht man B mit der **Auswahl** (V), wächst
oder dreht sich die ganze Figur, bleibt aber regelmässig.

### 2. Das Sechseck

Das **Lineal** (L) wählen und reihum je zwei Ecken anklicken: B–C, C–D, D–E, E–F, F–G, G–B. Das Lineal zieht Geraden
ohne Ende; aus den Seiten des Sechsecks wird so ein Dreiecksgitter.

![Die sechs Seiten als Geraden](../bilder/zirkel-2-sechseck.jpg)

### 3. Die Drehzentren konstruieren

Für die Symmetrie brauchen wir drei Punkte exakt: den Mittelpunkt **A** (dort dreht sich alles sechsfach), die Mitte
der Strecke AB (zweifach) und die Mitte des Dreiecks ABC (dreifach). Mit dem Lineal:

1. die Gerade durch A und B;
2. die Gerade durch C und G – sie halbiert AB;
3. die Gerade durch A und den Punkt rechts oben, in dem sich die Kreise um B und um C noch einmal schneiden (er heisst
   dann **H**) – sie geht durch die Mitte des Dreiecks ABC.

Dann mit dem **Punkt** (P) die beiden neuen Schnittpunkte anklicken: **I** auf AB und **J** darüber.

![Die Hilfsgeraden und die Punkte I und J](../bilder/zirkel-3-zentren.jpg)

Rechts listet **Schritte** die Konstruktion: »I – Schnitt von m und n«, »J – Schnitt von n und o«. Der **Graph**
zeigt, woraus jedes Element entsteht:

![Die Konstruktion mit offenem Graphen](../bilder/ansicht-konstruktion.jpg)

**Datei → Konstruktion speichern …** schreibt [sechseck.construction.svg](../dateien/sechseck.construction.svg).

## Symmetrie

### 4. An die Symmetrie übergeben

**Datei → Symmetrie bestimmen**. Die Konstruktion erscheint als Bild in der Ansicht **Symmetrie**; die Werkzeuge rasten
nun genau an ihren Punkten und Geraden ein.

![Die Konstruktion in der Symmetrie](../bilder/zirkel-4-symmetrie.jpg)

### 5. Elemente einzeichnen

1. **Drehzentrum** (D): **6** drücken, auf A klicken; **3** drücken, auf J klicken; **2** drücken, auf I klicken.
2. **Spiegelachse** (S): von A nach I ziehen, von I nach J, von J nach A. Die Spiegel rasten an den Geraden der
   Konstruktion ein und laufen über das ganze Bild.

Alle sechs Elemente sind eingerastet und damit verankert: tiler verschiebt sie beim Einpassen nicht.

![Drei Drehzentren und drei Spiegel, vergrössert](../bilder/zirkel-5-elemente.jpg)

### 6. Die Gruppe wählen

**⌘A** wählt alle Elemente; die Tabelle lässt nur noch Gruppen mit 6-Zentren und Spiegeln zu. **\*632** anklicken.
Der Orbifold – ein Dreieck – erscheint im Bild. Seine Ecken sind schon zugeordnet, denn jede Ordnung kommt nur einmal
vor: **B → r₁** (das 6-Zentrum), **C → r₂** (3), **A → r₃** (2). Die drei Spiegel a, b, c sind noch offen.

![Der Orbifold von *632 im Bild, die Ecken zugeordnet](../bilder/zirkel-6-orbifold-im-bild.jpg)

### 7. Die Spiegel zuordnen

**a** liegt zwischen dem 6- und dem 2-Zentrum: auf den waagrechten Spiegel ziehen. Während man zieht, ist alles
ausser den Spiegeln ausgegraut.

![a wird gezogen; nur die Spiegel bleiben hell](../bilder/zirkel-7-ziehen.jpg)

Dann **b** (zwischen 6 und 3) auf den schrägen Spiegel und **c** (zwischen 2 und 3) auf den senkrechten. Der Orbifold
ist eingepasst: »\*632 (p6m) · aus der Symmetrie · mit Inhalt«.

![Eingepasst](../bilder/zirkel-8-eingepasst.jpg)

**Datei → Orbifold speichern …** schreibt [sechseck.p6m.orbifold.svg](../dateien/sechseck.p6m.orbifold.svg).

## Parkettierung

### 8. Das Muster

Die Ansicht **Parkettierung** breitet das Dreieck über die Ebene aus: an jedem Spiegel gespiegelt. Aus dem kleinen
Ausschnitt der Konstruktion wird das unendliche Muster.

![Das Muster in der Parkettierung](../bilder/zirkel-9-parkettierung.jpg)

### 9. Eine Kachel und zwei Bänder

1. **Kachel** (M): die sechs Ecken eines Sechsecks reihum anklicken und zurück zur ersten. Die Ecken rasten an den
   Punkten der Konstruktion ein, in jeder Kopie. Die Kachel **K1** erscheint rechts unter **Kacheln**, mit Füllung,
   Umrissfarbe und Linientyp.
2. **Band** (N): jede zweite Ecke anklicken – ein Dreieck – und zurück zur ersten: die geschlossene Bandlinie **B1**.
3. Noch einmal **Band** mit den anderen drei Ecken: **B2**. Zusammen ergeben sie einen sechszackigen Stern.

![Das Sechseck K1 und die Bandlinien B1 und B2](../bilder/zirkel-10-kachel-und-baender.jpg)

**Datei → Kacheln speichern …** und **Bänder speichern …** schreiben [sechseck.tile.svg](../dateien/sechseck.tile.svg)
und [stern.band.svg](../dateien/stern.band.svg).

## Mosaik

### 10. Zusammensetzen

In der Ansicht **Mosaik** holt **Datei → Kacheln und Bänder der Parkettierung übernehmen** die drei Stücke in die
**Bibliothek**. Das Sechseck ins Bild ziehen, dann B1 und B2 darauf: Kommen ihre Ecken denen des Sechsecks nahe,
rasten sie ein. Wo die Bandlinien sich kreuzen, werden sie zu Bändern, die übereinander liegen.

![Sechseck und Stern im Mosaik](../bilder/zirkel-11-mosaik.jpg)

### 11. Der Rapport

**Rapport** (T): auf die linke Ecke des Sechsecks klicken (den Ursprung), dann auf die Ecke rechts oben und die Ecke
rechts unten. Die beiden Verschiebungen führen das Sechseck zu seinen Nachbarn; ihre Zelle, eine Raute, ist violett
gestrichelt. Ringsum erscheinen die Kopien des Rapports, blasser: Das Mosaik füllt die Ebene.

![Der Rapport und seine Kopien](../bilder/zirkel-12-rapport.jpg)

### 12. Farbe und Flechtung

Rechts unter **Bänder** die Farbe der Bänder auf ein dunkles Blau stellen und die **Breite** auf 9. Dann
**Abwechselnd flechten**: An jeder Kreuzung liegt jetzt ein Band oben, und entlang jedes Bandes wechseln oben und
unten sich ab. Ein Klick auf eine Kreuzung in der Zelle dreht sie um, an allen Kopien.

![Das geflochtene Mosaik](../bilder/zirkel-13-geflochten.jpg)

**Datei → Mosaik speichern …** schreibt [stern.mosaic.svg](../dateien/stern.mosaic.svg); **Rapport als SVG
exportieren …** die nahtlose Zelle, [stern-rapport.svg](../dateien/stern-rapport.svg).

## Was man dabei gesehen hat

- Eine [Konstruktion](../konzepte/euklidische-konstruktionen.md) ist exakt, und tiler nutzt das in jeder Ansicht:
  Elemente in der Symmetrie und Ecken in der Parkettierung rasten an ihren Punkten ein.
- Die Symmetrie \*632 hat einen [Orbifold](../konzepte/orbifold.md), der nur ein Zwölftel eines Sechsecks ist. Alles
  andere entsteht durch Spiegeln.
- Kacheln und Bänder werden auf dem Muster gezeichnet, im Mosaik aber frei zusammengesetzt: Der Rapport legt fest,
  wie sich das Ergebnis wiederholt.
