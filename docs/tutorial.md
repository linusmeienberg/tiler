# Tutorial: die Symmetrie eines Musters bestimmen

Dieses Tutorial führt Schritt für Schritt durch die **Analyse** von zwei Mustern
des Beispielblatts »Die 17 Ornamentgruppen« (Menü **Beispiele**): **pg** mit
der Gruppe **xx** und **pgg** mit der Gruppe **22x**. Die Bilder sind
Bildschirmfotos aus tiler.

Die Idee in einem Satz: Man zeichnet einige Symmetrieelemente ein, die man im
Muster sieht. Dann sagt man tiler, welches Element des **Orbifolds** auf
welchem eingezeichneten Element liegt. tiler legt den Orbifold daraufhin ins
Bild und schneidet ihn aus.

## Die Elemente

| Werkzeug | Taste | was man einzeichnet |
|---|---|---|
| **Auswahl** | V | Elemente auswählen: anklicken, mit Shift ergänzen oder ein Rechteck aufziehen. Die ausgewählten Elemente bestimmen den Orbifold |
| **Verschiebung** | T | von einem Punkt zu einem gleichwertigen Punkt ziehen, der nur durch Verschieben entsteht, ohne Drehen oder Spiegeln (Conway nennt das ein »Wunder«) |
| **Drehzentrum** | D | auf einen Punkt klicken, um den sich das Muster drehen lässt; 2, 3, 4 oder 6 wählt die Ordnung |
| **Spiegelachse** | S | entlang einer Spiegellinie ziehen |
| **Gleitachse** | G | entlang der Achse einer Gleitspiegelung ziehen, vom Start- zum Endpunkt: Die Länge ist der Gleitvektor |

Ein Gitter braucht es nicht. Der Orbifold ist ein Vieleck, das im Bild
festgelegt werden muss. Seine Ecken sind Drehzentren, seine Kanten Spiegel oder
paarweise verklebt, durch eine Drehung, eine Gleitspiegelung oder eine
Verschiebung. Ecken, Spiegel, Gleitspiegelungen und Verschiebungen zusammen
legen ihn fest.

## pg (xx): zwei Gleitachsen

**1.** Im Menü **Beispiele** »Die 17 Ornamentgruppen« laden.

![Das Beispielblatt](tutorial/pg-1-beispiel.jpg)

**2.** Auf das Muster pg zoomen (⌘ + Scrollen).

![pg vergrößert](tutorial/pg-2-ausschnitt.jpg)

**3.** Einzeichnen:

- zwei **Gleitachsen** g₁ und g₂ (G), jeweils vom Start- zum Endpunkt einer
  Gleitspiegelung: Ein Motiv oberhalb der Achse wird an ihr gespiegelt und um
  die Pfeillänge verschoben;
- eine **Verschiebung** v₁ (T) von einem Motiv zum nächsten gleich
  ausgerichteten Motiv entlang der Achsen.

Die Achsen sind von Hand leicht schief gezeichnet; das macht nichts.

![Zwei Gleitachsen und eine Verschiebung](tutorial/pg-3-gezeichnet.jpg)

**4.** Mit dem **Auswahlwerkzeug** (V) ein Rechteck um die drei Elemente
aufziehen (oder sie mit Shift-Klick auswählen); sie werden gelb hinterlegt. Die Gruppentabelle rechts blasst alle Gruppen aus, die diese
Elemente nicht haben können.

![Markiert: die Tabelle grenzt ein](tutorial/pg-4-markiert.jpg)

**5.** In der Tabelle **xx** wählen. Darunter erscheint der Orbifold von xx, ein
Rechteck:

- **a** und **c** sind die beiden Gleitspiegelungen. Jede verklebt die zwei
  Hälften einer langen Kante, deshalb steht jeder Buchstabe zweimal da.
- **b** ist die Verschiebung zwischen linker und rechter Kante. Sie ist schon
  zugeordnet (»b → v₁«), weil v₁ die einzige Verschiebung ist.

![xx gewählt](tutorial/pg-5-gruppe.jpg)

**6.** **a** aus der Leiste auf g₁ ziehen …

![a auf g₁ ziehen](tutorial/pg-6-ziehen.jpg)

**7.** … und **c** auf g₂. Damit ist xx **eingepasst**:

- Der Orbifold liegt als Rechteck zwischen den beiden Achsen im Bild.
- Die eingezeichneten Elemente sind korrigiert (die schiefen Achsen liegen
  jetzt parallel).
- Die Mosaik-Anzeige oben rechts zeigt den ausgeschnittenen Inhalt.

Der Abstand der Achsen legt die Höhe des Rechtecks fest, der doppelte
Gleitvektor seine Breite. Die Verschiebung b sagt dasselbe noch einmal; mit nur
einer Gleitachse wäre sie nötig.

![xx eingepasst](tutorial/pg-7-eingepasst.jpg)

**8.** Im Modus **Generierung** wird das Muster aus dem Orbifold neu gekachelt.

![Generierung aus dem Orbifold](tutorial/pg-8-generierung.jpg)

## pgg (22x): Drehzentren, eine Gleitachse, eine Verschiebung

**1.–2.** Das Beispielblatt laden und auf pgg zoomen.

![Das Beispielblatt](tutorial/pgg-1-beispiel.jpg)

![pgg vergrößert](tutorial/pgg-2-ausschnitt.jpg)

**3.** Einzeichnen:

- drei **2-Zentren** r₁, r₂, r₃ (D, dann Taste 2), nebeneinander auf einer
  Linie. Um jedes lässt sich das Muster um 180° drehen;
- eine **Verschiebung** v₁ von r₃ bis r₂;
- eine **Gleitachse** g₁ mit ihrem Gleitvektor, unterhalb der Zentren.

![Drei 2-Zentren, eine Verschiebung, eine Gleitachse](tutorial/pgg-3-gezeichnet.jpg)

**4.** Alle fünf auswählen (Rechteck aufziehen oder ⌘A). Es bleiben sechs Gruppen
möglich.

![Markiert](tutorial/pgg-4-markiert.jpg)

**5.** **22x** wählen. Der Orbifold von 22x ist ein Fünfeck:

- **A**, **B**, **C** sind die Ecken mit 2-Zentren.
- **a** ist die Verschiebung zwischen den zwei kurzen senkrechten Kanten.
- **b** ist die Gleitspiegelung, die die beiden schrägen Kanten verklebt. Ihre
  Achse (gestrichelt) läuft durch das Innere des Orbifolds, nicht entlang der
  Kanten.

a und b sind schon zugeordnet, weil es von beiden nur eines gibt.

![22x gewählt](tutorial/pgg-5-gruppe.jpg)

**6.** Die Ecken zuordnen: **A** auf r₁ ziehen …

![A auf r₁ ziehen](tutorial/pgg-6-ziehen.jpg)

**7.** … **B** auf r₂ und **C** auf r₃. Eingepasst: Der Orbifold liegt unter den
Zentren im Bild.

![22x eingepasst](tutorial/pgg-7-eingepasst.jpg)

**8.** Die Generierung aus dem Orbifold.

![Generierung aus dem Orbifold](tutorial/pgg-8-generierung.jpg)

## Wenn etwas nicht passt

- **Grau in der Tabelle:** Die Gruppe kann die ausgewählten Elemente nicht haben;
  der Tooltip sagt, warum (z. B. »hat kein 4-Zentrum«). Häufige Ursache: Das
  Drehzentrum-Werkzeug stand noch auf einer anderen Ordnung.
- **»Damit die Lage feststeht, fehlt noch …«:** Die zugeordneten Elemente legen
  den Orbifold noch nicht fest. tiler nennt die Elemente des Orbifolds, von
  denen eines noch fehlt.
- **Roter Kasten im Bild:** Die Zuordnung widerspricht sich, z. B. drei
  Zentren, die nicht die Ecken eines Orbifolds sein können. Das betroffene
  Element ist rot markiert; es müsste um mehr als 10 % der Größe des Orbifolds
  verschoben werden.
- **Prüfen:** Im Menü **Ansicht** setzt »Bild: aus dem Orbifold« das Bild nur
  aus dem ausgeschnittenen Orbifold neu zusammen, »Bild: Abweichung« zeigt rot,
  wo das vom Original abweicht.
