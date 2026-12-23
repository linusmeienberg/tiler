[Dokumentation](../README.md) › Begriffe › Symmetrieelemente

# Symmetrieelemente

Eine **Symmetrie** eines Musters ist eine Bewegung der Ebene, nach der das Muster genau so aussieht wie vorher. In der
Ebene gibt es vier Arten von Bewegungen, die Längen erhalten, und jede hat ein Element, an dem man sie erkennt:

| Bewegung | Element | in tiler | Taste |
|---|---|---|---|
| **Verschiebung** | ein Vektor: wie weit und wohin | Pfeil von einem Punkt zu einem gleichwertigen | T |
| **Drehung** | ein Drehzentrum mit seiner Ordnung n: das Muster deckt sich nach 1/n Umdrehung | Raute mit der Ordnung (2, 3, 4, 6) | D |
| **Spiegelung** | eine Spiegelachse | Linie | S |
| **Gleitspiegelung** | eine Gleitachse mit Gleitvektor: spiegeln und dabei entlang der Achse verschieben | gestrichelte Linie mit Pfeil | G |

Bei einem Muster, das die Ebene in zwei Richtungen füllt (einem **Ornament**), kommen Drehzentren nur mit den Ordnungen
2, 3, 4 und 6 vor – die **kristallographische Beschränkung**: Eine Fünferdrehung verträgt sich nicht mit Verschiebungen
in zwei Richtungen.

## Woran man sie im Bild erkennt

- **Drehzentrum:** Um den Punkt herum wiederholt sich dasselbe Motiv n-mal, jeweils gedreht. Bei einer Zweierdrehung
  steht das Motiv gegenüber auf dem Kopf.
- **Spiegelachse:** Links und rechts der Linie sind Spiegelbilder, das Motiv berührt die Achse symmetrisch.
- **Gleitachse:** Das Spiegelbild liegt nicht gegenüber, sondern entlang der Achse versetzt – wie Fussspuren im Sand.
- **Verschiebung:** Dasselbe Motiv, gleich ausgerichtet, an anderer Stelle. Conway nennt eine Verschiebung, die nicht
  durch Drehungen und Spiegelungen schon erklärt ist, ein »Wunder«.

## Wie tiler sie verwendet

In der [Symmetrie](../ansichten/symmetrie.md) zeichnet man Elemente ein, die man sieht. Es braucht nicht alle: Die
Elemente, die man auswählt, müssen nur die Lage des [Orbifolds](orbifold.md) festlegen. Was dafür nötig ist, hängt von
der Gruppe ab: Bei \*632 genügen das 6-, das 3- und das 2-Zentrum, bei xx zwei Gleitachsen und eine Verschiebung.

Die Art der ausgewählten Elemente – ihre Ordnung, ob Spiegel, Gleitachse oder Verschiebung, und ob ein Drehzentrum
auf einem Spiegel liegt – grenzt die [Symmetriegruppen](symmetriegruppen.md) ein. Ihre **Lage** wertet tiler erst beim
Einpassen aus: Der Orbifold wird so ins Bild gelegt, dass seine Ecken, Kanten und Verklebungen möglichst genau auf den
zugeordneten Elementen liegen. Dabei werden die Elemente auf die exakte Lage korrigiert; verankerte (an einer
Konstruktion oder einem SVG eingerastete) bleiben, wo sie sind.

Welches Element welchem Teil des Orbifolds entspricht, sagt man selbst, indem man die Buchstaben des Orbifolds auf die
Elemente zieht. tiler ordnet nur zu, was eindeutig ist, und rät nichts.

Prüfen, ob die eingezeichnete Symmetrie stimmt: »Ansicht → Bild: Abweichung« setzt das Bild aus dem Orbifold neu
zusammen und zeigt rot, wo es vom Original abweicht.
