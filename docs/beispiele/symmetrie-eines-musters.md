[Dokumentation](../README.md) › Beispiele › Die Symmetrie eines Musters bestimmen

# Die Symmetrie eines Musters bestimmen

Ein Muster vom Beispielblatt, **p4g**: Wir zeichnen seine Symmetrieelemente ein, finden die Gruppe **4\*2** und legen
ihren Orbifold so ins Bild, dass tiler ihn genau einpasst. Dauer: fünf Minuten. Begriffe:
[Symmetrieelemente](../konzepte/symmetrieelemente.md), [Symmetriegruppen](../konzepte/symmetriegruppen.md),
[Orbifold](../konzepte/orbifold.md).

## 1. Das Beispielblatt laden

In der Ansicht **Symmetrie** im Menü **Beispiele** »Die 17 Ornamentgruppen« wählen.

![Das Beispielblatt](../bilder/muster-1-beispielblatt.jpg)

Mit ⌘ + Scrollen auf das Muster **p4g** zoomen (dritte Zeile, zweites von links).

![Das Muster p4g, vergrössert](../bilder/muster-2-ausschnitt.jpg)

## 2. Symmetrieelemente einzeichnen

Was sieht man? Vier dunkle Bögen drehen sich um einen Punkt zwischen ihnen: ein **4-Zentrum**. Zwischen zwei solchen
Punkten liegen Stellen, um die sich das Muster um 180° dreht: **2-Zentren**. Und diagonal verlaufen Linien, an denen
das Muster gespiegelt ist: **Spiegelachsen**.

1. **Drehzentrum** (D) wählen, **4** drücken und auf das 4-Zentrum klicken.
2. **2** drücken und auf zwei 2-Zentren klicken: eines rechts neben dem 4-Zentrum, eines darunter.
3. **Spiegelachse** (S) wählen und entlang der Diagonale durch die beiden 2-Zentren ziehen.

Das Beispielblatt ist eine Vektorgrafik: Die Werkzeuge rasten an seinen Ecken und Kanten ein (die kleinen grauen
Punkte), und eingerastete Elemente sind verankert.

![Die Spiegelachse wird gezogen; die grauen Punkte sind Ecken des SVG, an denen sie einrastet](../bilder/muster-3-spiegel-ziehen.jpg)

![Ein 4-Zentrum, zwei 2-Zentren, ein Spiegel](../bilder/muster-4-elemente.jpg)

## 3. Auswählen: die Tabelle grenzt ein

Mit der **Auswahl** (V) alle Elemente wählen: ein Rechteck darum aufziehen oder ⌘A. Die Gruppentabelle rechts blasst
alle Gruppen aus, die diese Elemente nicht haben können. Übrig bleiben **\*442** und **4\*2** – beide haben 4- und
2-Zentren und Spiegel. Der Unterschied: Bei \*442 läuft durch das 4-Zentrum ein Spiegel, bei 4\*2 nicht.

![Noch zwei Gruppen möglich](../bilder/muster-5-tabelle.jpg)

## 4. Die Gruppe wählen

Durch unser 4-Zentrum geht kein Spiegel: In der Tabelle **4\*2** anklicken. Der Orbifold von 4\*2 – ein Dreieck –
erscheint im Bild. Was eindeutig ist, hat tiler schon zugeordnet: **A** ist das einzige 4-Zentrum, **a** der einzige
Spiegel (beide grün). **B** und **C** sind 2-Zentren, und davon gibt es zwei: welches welches ist, sagen wir.

![Der Orbifold von 4*2 im Bild, A und a schon zugeordnet](../bilder/muster-6-orbifold-im-bild.jpg)

## 5. Die Buchstaben auf die Elemente ziehen

**B** auf das 2-Zentrum rechts neben dem 4-Zentrum ziehen. Solange man zieht, ist alles ausgegraut, worauf B nicht
passt – nur die beiden 2-Zentren bleiben hell.

![Während B gezogen wird, bleiben nur die 2-Zentren hell](../bilder/muster-7-ziehen.jpg)

Dann **C** auf das 2-Zentrum darunter. Jetzt legt die Zuordnung den Orbifold fest: tiler passt ihn genau ein,
korrigiert die Elemente auf die exakte Lage und schneidet das Motiv aus. Rechts oben steht der Orbifold mit seinem
Inhalt, »4\*2 (p4g) · aus der Symmetrie · mit Inhalt«.

![Eingepasst](../bilder/muster-8-eingepasst.jpg)

Ein Buchstabe lässt sich jederzeit auf ein anderes passendes Element ziehen; ins Leere gezogen hebt er seine Zuordnung
auf.

## 6. Prüfen

»Ansicht → Bild: aus dem Orbifold« setzt das Bild nur aus dem Inhalt des Dreiecks neu zusammen. Innerhalb des Musters
p4g sieht es aus wie das Original.

![Das Bild, aus dem Orbifold neu zusammengesetzt](../bilder/muster-9-aus-dem-orbifold.jpg)

»Ansicht → Bild: Abweichung« zeigt rot, wo es vom Original abweicht: Im Muster p4g ist fast nichts rot, die
Nachbarmuster des Blatts dagegen schon – sie haben eine andere Symmetrie. Die Zahl unten gilt für das ganze Bild und
ist deshalb hier hoch; bei einem Foto, das nur ein Muster zeigt, ist sie aussagekräftig.

![Die Abweichung: rot, wo das Bild nicht zum Orbifold passt](../bilder/muster-10-abweichung.jpg)

## 7. Weiter

- **Datei → Orbifold speichern …** schreibt `p4g.orbifold.svg` ([diese Datei](../dateien/p4g.orbifold.svg),
  [Format](../dateiformate.md#orbifold-orbifoldsvg)).
- Die Ansicht [Orbifold](../ansichten/orbifold.md) zeigt das Dreieck als Kegeltüte, die
  [Parkettierung](../ansichten/parkettierung.md) das Muster, wie es aus dem Orbifold entsteht.
- Zum Üben: die anderen 16 Muster des Blatts. Der Titel über jedem nennt die Lösung.
