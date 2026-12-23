# tiler

Symmetrien in Mustern entdecken, sie als räumlichen Körper ansehen und daraus eigene Ornamente machen – von der
Konstruktion mit Zirkel und Lineal bis zum geflochtenen Mosaik. Alles läuft im Browser, ohne Server.

**Ausprobieren:** https://linusmeienberg.github.io/tiler/ · **[Dokumentation](docs/README.md)**

![tiler: der Orbifold der Gruppe 4*2, eingepasst in ein Muster](docs/bilder/muster-8-eingepasst.jpg)

<p>
<img src="docs/bilder/zirkel-3-zentren.jpg" width="32%" alt="Konstruktion mit Zirkel und Lineal">
<img src="docs/bilder/malen-2-bemalt.jpg" width="32%" alt="Ein bemalter Orbifold als Kissen">
<img src="docs/bilder/zirkel-13-geflochten.jpg" width="32%" alt="Ein geflochtenes Mosaik mit Rapport">
</p>

## Was tiler kann

Fliesen, Tapeten und Mosaike wiederholen ihr Motiv nach festen Regeln: verschoben, gedreht, gespiegelt. Dafür gibt es
genau 17 Möglichkeiten, die Ornamentgruppen. tiler arbeitet mit ihnen in fünf Ansichten:

- **Konstruktion** – Muster mit Zirkel und Lineal konstruieren, exakt und veränderbar: Zieht man einen Punkt, folgt
  die ganze Konstruktion. Gruppen von Schritten lassen sich wie eigene Werkzeuge wiederverwenden.
- **Symmetrie** – in einem Foto, einer Vektorgrafik oder einer Konstruktion Drehzentren, Spiegel, Gleitachsen und
  Verschiebungen einzeichnen. tiler grenzt die möglichen Gruppen ein; man legt den Orbifold der Gruppe ins Bild und
  zieht seine Buchstaben auf die Elemente, tiler passt ihn genau ein und schneidet das Motiv aus. Ob die Symmetrie
  stimmt, zeigt ein Vergleich mit dem Bild.
- **Orbifold** – das kleinste Stück des Musters, an seinen Kanten zusammengeklebt, als Körper in 3D: Kegel, Kissen,
  Tetraeder, Torus, Möbiusband und mehr. Man kann darauf malen; jeder Strich erscheint im ganzen Muster.
- **Parkettierung** – der Orbifold über die Ebene ausgebreitet, als Vektorgrafik; darauf Kacheln und Bänder zeichnen,
  deren Ecken exakt an den Punkten des Musters einrasten, und Kopien zu einem Stück zusammensetzen.
- **Mosaik** – Kacheln und Bänder frei zusammensetzen, sie rasten aneinander ein; den Rapport festlegen, mit dem sich
  das Mosaik wiederholt, und die Bänder flechten. Export als SVG oder PNG, als nahtlose Kachel.

Jede Ansicht speichert als SVG-Zeichnung mit den genauen Daten darin, die die nächste lädt.

## Dokumentation

- [Die Ansichten](docs/README.md#die-ansichten) – Werkzeuge, Menüs und Seitenleiste, mit Bildern
- Beispiele zum Nachmachen: [Die Symmetrie eines Musters bestimmen](docs/beispiele/symmetrie-eines-musters.md) ·
  [Vom Zirkel zum Mosaik](docs/beispiele/vom-zirkel-zum-mosaik.md) · [Einen Orbifold bemalen](docs/beispiele/orbifold-bemalen.md)
- Begriffe: [Euklidische Konstruktionen](docs/konzepte/euklidische-konstruktionen.md) ·
  [Symmetrieelemente](docs/konzepte/symmetrieelemente.md) · [Symmetriegruppen](docs/konzepte/symmetriegruppen.md) ·
  [Orbifold](docs/konzepte/orbifold.md)
- [Dateiformate](docs/dateiformate.md) · [Entwicklung](docs/entwicklung.md)

## Entwicklung

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # Unit-Tests;  npm run e2e: Browsertests
```

Mehr unter [Entwicklung](docs/entwicklung.md).

## Lizenz

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): Nutzen,
weitergeben und verändern ist für nicht-kommerzielle Zwecke erlaubt, mit
Namensnennung (»tiler« von Linus Meienberg, mit Link auf dieses Repository).
Volltext in [LICENSE](LICENSE).

Ausgenommen sind die Beispielfotos (`.jpg`) in `public/beispiele/`: Sie stehen unter
ihren eigenen freien Lizenzen (CC BY bzw. CC BY-SA), siehe
[NACHWEIS.md](public/beispiele/NACHWEIS.md).
