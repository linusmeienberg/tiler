[Dokumentation](../README.md) › Begriffe › Symmetriegruppen

# Symmetriegruppen

Alle Symmetrien eines Musters zusammen bilden seine **Symmetriegruppe**: Zwei Symmetrien nacheinander sind wieder eine,
und jede lässt sich rückgängig machen. Für Muster, die die Ebene in zwei Richtungen periodisch füllen, gibt es genau
**17** Gruppen, die **Ornamentgruppen** (auch Tapetengruppen, englisch *wallpaper groups*). Jedes Fliesenmuster,
jede Tapete, jedes Mosaik gehört zu einer davon.

![Das Beispielblatt: ein Muster zu jeder der 17 Gruppen](../bilder/muster-1-beispielblatt.jpg)

*Das Beispielblatt »Die 17 Ornamentgruppen« (Menü Beispiele in der Symmetrie), von tiler selbst gezeichnet.*

## Conway-Notation

tiler schreibt die Gruppen in der **Orbifold-Notation von Conway**; daneben steht der ältere kristallographische Name
(z. B. \*442 = p4m). Die Notation beschreibt den [Orbifold](orbifold.md), also wie das kleinste Stück des Musters
zusammengeklebt ist:

| Zeichen | Bedeutung |
|---|---|
| Ziffer n vor dem \* | ein Drehzentrum der Ordnung n, durch das kein Spiegel geht (eine Kegelspitze) |
| \* | ein Spiegel als Rand |
| Ziffer n nach dem \* | eine Ecke, in der sich Spiegel treffen, mit einer Drehung der Ordnung n (eine Spiegelecke) |
| x | eine Gleitspiegelung, die keinen Spiegel kreuzt (ein »Wunder« der Spiegelung) |
| o | nur Verschiebungen (ein Henkel) |

Beispiel: **\*442** heisst: Spiegel, an denen Ecken mit 4, 4 und 2 entstehen. **4\*2** heisst: ein 4-Zentrum ohne
Spiegel und eine Spiegelecke der Ordnung 2.

**Die Preisprobe.** Jedes Zeichen hat einen Preis: n vor dem \* kostet (n−1)/n, n nach dem \* (n−1)/2n, \* und x je 1,
o 2. Bei jeder ebenen Ornamentgruppe ergibt die Summe genau 2 – das ist die Bedingung, dass der Orbifold flach ist
(Euler-Charakteristik 0). So lassen sich die 17 Gruppen herleiten.

## Die 17 Gruppen

| Conway | kristallographisch | Drehungen | Spiegel | x (Gleitspiegelung, die keinen Spiegel kreuzt) |
|---|---|---|---|---|
| o | p1 | – | – | – |
| 2222 | p2 | 2 | – | – |
| 333 | p3 | 3 | – | – |
| 442 | p4 | 4, 2 | – | – |
| 632 | p6 | 6, 3, 2 | – | – |
| xx | pg | – | – | ja |
| 22x | pgg | 2 | – | ja |
| \*\* | pm | – | ja | – |
| \*x | cm | – | ja | ja |
| \*2222 | pmm | 2 | ja | – |
| 22\* | pmg | 2 | ja | – |
| 2\*22 | cmm | 2 | ja | – |
| \*333 | p3m1 | 3 | ja | – |
| 3\*3 | p31m | 3 | ja | – |
| \*442 | p4m | 4, 2 | ja | – |
| 4\*2 | p4g | 4, 2 | ja | – |
| \*632 | p6m | 6, 3, 2 | ja | – |

## Wie tiler sie verwendet

- **Gruppentabelle** in der [Symmetrie](../ansichten/symmetrie.md): die 17 Gruppen, Spalten nach der höchsten
  Drehordnung. Sie blasst aus, was die ausgewählten Elemente nicht haben können: Ein ausgewähltes 4-Zentrum schliesst
  alle Gruppen ohne Vierer aus, ein 4-Zentrum auf einem ausgewählten Spiegel lässt \*442 zu, aber nicht 4\*2.
- Zu jeder Gruppe kennt tiler einen **Standard-Orbifold**: ein Vieleck mit den Ecken, Spiegelkanten und Verklebungen
  der Gruppe. Den legt man beim Zuordnen ins Bild.
- Eine Gruppe wählen, ohne Bild: Es entsteht ein leerer Orbifold, den man [bemalen](../beispiele/orbifold-bemalen.md)
  kann.

Zum Weiterlesen: J. H. Conway, H. Burgiel, C. Goodman-Strauss, *The Symmetries of Things* (2008); J. H. Conway,
D. H. Huson, *The Orbifold Notation for Two-Dimensional Groups* (2002).
