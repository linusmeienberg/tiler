[Dokumentation](../README.md) › Begriffe › Orbifold

# Orbifold

Ein Muster mit Symmetrie wiederholt sich. Das kleinste Stück, aus dem es durch seine Symmetrien entsteht, heisst
**Fundamentalbereich**: Seine Kopien unter allen Symmetrien bedecken die Ebene genau einmal. Klebt man an diesem Stück
die Kanten zusammen, die durch eine Symmetrie aufeinander abgebildet werden, entsteht der **Orbifold** – die Ebene
»geteilt durch die Gruppe«. Jeder Punkt des Orbifolds steht für alle gleichwertigen Punkte des Musters.

![Der Orbifold von 4*2, eingepasst in das Muster p4g](../bilder/muster-8-eingepasst.jpg)

*Der Orbifold von 4\*2 auf dem Muster p4g: ein Dreieck. Die Hypotenuse ist ein Spiegel (blau), die beiden anderen
Kanten werden durch die Vierteldrehung um A aufeinander geklebt (die Pfeile an den Kanten).*

## Der Orbifold in tiler

tiler verwendet einen festen Fundamentalbereich je Gruppe, und nennt ihn selbst den Orbifold:

- seine **Ecken** sind Drehzentren und Spiegelecken – Buchstaben A, B, C …;
- seine **Kanten** sind Spiegel oder paarweise verklebt, durch eine Drehung, eine Verschiebung oder eine
  Gleitspiegelung – Buchstaben a, b, c …;
- seine Form ist durch die Gruppe festgelegt, bis auf Grösse, Lage und, wo die Gruppe es erlaubt, Streckung.

Der Orbifold ist der eigentliche Zustand von tiler: Gruppe, **Motiv** (der Bildinhalt im Orbifold) und **Malerei**
zusammen. Ein Gitter braucht es nicht. Die Kopien des Musters entstehen, indem man den Orbifold über seine Kanten
fortsetzt: an einem Spiegel gespiegelt, an einer verklebten Kante auf der Partnerkante weiter.

So erscheint er in den Ansichten:

| Ansicht | der Orbifold als |
|---|---|
| [Symmetrie](../ansichten/symmetrie.md) | Vorlage, die man ins Bild legt und mit Buchstaben den eingezeichneten Elementen zuordnet; eingepasst schneidet er das Motiv aus |
| [Orbifold](../ansichten/orbifold.md) | Körper in 3D, zum Ansehen und Bemalen |
| [Parkettierung](../ansichten/parkettierung.md) | ausgebreitet über die Ebene, als Grundlage für Kacheln und Bänder |

## Der Orbifold als Körper

Klebt man die Kanten tatsächlich zusammen, entsteht ein Körper:

| Gruppe | Körper | unverzerrt? |
|---|---|---|
| \*2222, \*442, \*333, \*632 | das Vieleck selbst, flach, der Rand ganz aus Spiegeln | ja |
| \*\* | Zylinder, beide Ränder Spiegel | ja |
| 4\*2, 3\*3, 2\*22 | Kegeltüte um die Kegelspitze, der Rand Spiegel | ja |
| 442, 632, 333 | Kissen: das Vieleck gefaltet, die Kegelspitzen als Ecken | flach ja, aufgebläht leicht gedehnt |
| 22\* | Tasche, offen entlang des Spiegels | wie Kissen |
| 2222 | Tetraeder, die vier Ecken sind die vier Arten von 2-Zentren | ja |
| o | Torus (Donut) | nein |
| \*x | Möbiusband, der Rand Spiegel | nein |
| xx | Kleinsche Flasche, durchdringt sich selbst | nein |
| 22x | Kreuzhaube (projektive Ebene) mit zwei Kegelspitzen | nein |

Die unverzerrten Körper entstehen durch Rollen oder Falten, wie bei Papier. Für die anderen gibt es im Raum keine
unverzerrte Form – beim Torus wäre aussen zu wenig und innen zu viel Fläche. tiler zeigt sie trotzdem und nennt, wie
stark die Textur gedehnt ist.

**Freiheitsgrade.** Stetig verschieben lässt sich ein Muster auf seinem Orbifold nur, wo eine Richtung von allen
Symmetrien respektiert wird: bei o, \*\*, \*x und xx. Dort gibt es in der Ansicht Orbifold einen Regler
»Verschiebung«. Bei allen Gruppen mit Drehzentren oder Spiegeln in mehreren Richtungen ist die Lage starr.

## Der Name

Conway nennt die Notation der [Symmetriegruppen](symmetriegruppen.md) Orbifold-Notation, weil sie genau diese Fläche
beschreibt: Eine Ziffer vor dem \* ist eine Kegelspitze, ein \* ein Rand aus Spiegeln, ein x eine Kreuzhaube, ein o ein
Henkel.
