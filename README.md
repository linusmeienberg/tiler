# tiler

Symmetrien in Mosaiken entdecken, sie als räumlichen Körper ansehen und
bemalen und daraus eigene Ornamente erzeugen. Alles läuft direkt im Browser.

**Ausprobieren:** https://linusmeienberg.github.io/tiler/

![Ein bemalter Orbifold wird zum Muster](docs/muster.jpg)

## Worum es geht

Fliesen, Tapeten, Stoffe und Mosaike wiederholen ihr Motiv nach festen Regeln:
Sie lassen sich verschieben, drehen oder spiegeln, ohne sich zu verändern.
Mathematisch gibt es dafür genau **17 Möglichkeiten**, die 17
Ornamentgruppen. tiler hilft,

- herauszufinden, welche davon ein Mosaik hat;
- den **Orbifold** zu sehen, also das kleinste Stück, aus dem sich das ganze
  Muster ergibt, zusammengeklebt zu einem Körper;
- aus einem Bild oder einer eigenen Malerei ein neues Muster zu machen.

Dafür gibt es drei Modi, umschaltbar oben links:

| Modus | wofür |
|---|---|
| **Analyse** | ein Foto laden, Symmetrieelemente einzeichnen, den Orbifold einpassen und prüfen |
| **Orbifold** | den Orbifold in 3D drehen, ansehen und bemalen |
| **Generierung** | das Mosaik als Muster sehen, auf der Ebene bemalen und exportieren |

Alle drei arbeiten am selben **Mosaik**: einer Symmetriegruppe und dem Inhalt
ihres Fundamentalbereichs. Rechts oben ist es immer zu sehen, als kleiner
flacher Orbifold mit seiner Gruppe. Darunter stehen alle 17 Gruppen als
Tabelle: Spalten nach der höchsten Drehordnung (1, 2, 3, 4, 6), Zeilen ohne
Spiegelung, nur mit Gleitspiegelung und mit Spiegeln. Die aktuelle Gruppe ist
blau.

Es gibt keinen Server: Bilder und Zeichnungen verlassen den Rechner nicht.

## Anwendungsbeispiele

### 1. Die Symmetrie eines Mosaiks bestimmen

![Analyse: der Orbifold von 22x, eingepasst in das Muster pgg](docs/analyse.jpg)

Eine ausführliche Anleitung mit Bildern zu jedem Schritt steht im
**[Tutorial](docs/tutorial.md)**.

1. Im Modus **Analyse** ein Foto laden (»Foto öffnen …« oder Datei
   hineinziehen). Das Menü **Beispiele** lädt
   - »Die 17 Ornamentgruppen«, ein Blatt mit einem Muster zu jeder Gruppe
     (`public/beispiele/ornamentgruppen.svg`, von tiler selbst gezeichnet,
     siehe `npm run beispiele`);
   - Fotos von Fliesenmosaiken der Alhambra (Bildnachweise in
     [public/beispiele/NACHWEIS.md](public/beispiele/NACHWEIS.md)).

   **Datei → Neu** beginnt mit einem leeren Arbeitsbereich.
2. Symmetrieelemente einzeichnen, die man im Bild sieht:
   - **Drehzentrum** (Taste D): auf einen Punkt klicken, um den sich das Muster
     drehen lässt. Mit 2, 3, 4 oder 6 wählt man, wie oft es sich bei einer
     vollen Umdrehung wiederholt;
   - **Spiegelachse** (S): entlang einer Linie ziehen, an der das Muster
     gespiegelt ist;
   - **Gleitachse** (G): entlang der Achse einer Gleitspiegelung ziehen, vom
     Start- zum Endpunkt. Die Länge ist der Gleitvektor;
   - **Verschiebung** (T): von einem Punkt zu einem gleichwertigen Punkt
     ziehen, der nur durch Verschieben entsteht, ohne Drehen oder Spiegeln
     (Conways »Wunder«).

   Beim Platzieren hilft eine lokale Vorschau: Rund um das Element wird das
   Bild gespiegelt, gedreht bzw. verschoben und, in einem weichen Fenster,
   über das Original geblendet. Stimmt die Lage, bleibt das Bild scharf;
   sonst entsteht ein Doppelbild. »Ansicht → Platzierungshilfe« wählt
   stattdessen die Abweichung (rot, wo sich Bild und bewegtes Bild
   unterscheiden) oder schaltet die Hilfe ab. Ein Gitter braucht es nicht.
3. Mit dem **Auswahlwerkzeug** (V) die Elemente auswählen, die den Orbifold
   festlegen sollen: anklicken, mit Shift ergänzen oder ein Rechteck um sie
   aufziehen. Liegen Elemente übereinander, zeigt der Zeiger, welches ein
   Klick trifft; ein weiterer Klick auf dieselbe Stelle nimmt das nächste. Die Auswahl bestimmt den Orbifold. Die Gruppentabelle blasst alle
   Gruppen aus, die diese Elemente nicht haben können (der Tooltip sagt, warum). Bleibt eine übrig,
   ist sie gewählt, sonst wählt man eine per Klick.
4. Unter der Tabelle erscheint der Orbifold der Gruppe mit Buchstaben: Ecken
   (A, B …) sind Drehzentren, Kanten (a, b …) Spiegel oder paarweise verklebt,
   durch eine Gleitspiegelung oder eine Verschiebung. Verklebte Kanten tragen
   ihren Buchstaben an einem Pfeil, der zeigt, wie man das Element im Bild
   einzeichnet: grün auf der gestrichelten Gleitachse, so lang wie der
   Gleitvektor, bzw. violett als Verschiebung von Kante zu Partnerkante. Die
   Buchstaben zieht man auf die ausgewählten Elemente im Bild. Was eindeutig ist,
   ordnet tiler selbst zu; geraten wird nichts. Mit dem ersten gezogenen
   Buchstaben sind Gruppe und Zuordnung fixiert: Ab dann bestimmen die
   zugeordneten Elemente den Orbifold, und die Auswahl lässt sich frei ändern
   (etwa um ein Element zu verschieben), ohne die Einpassung abzubrechen.
   Weitere Elemente kommen dazu, indem man einen Buchstaben auf sie zieht;
   ins Leere gezogen hebt er seine Zuordnung auf.
5. Sobald die Zuordnung den Orbifold festlegt, legt tiler ihn ins Bild
   (**eingepasst**). Die eingezeichneten Elemente werden dabei auf die genaue
   Lage korrigiert, Gruppe und ausgeschnittener Inhalt gehen ins Mosaik über.
   Fehlt noch etwas, nennt die Mosaik-Anzeige, was. Widerspricht sich die
   Zuordnung, erscheint ein roter Hinweis im Bild, und das betroffene Element
   ist rot markiert. »Gruppenwahl aufheben« beginnt die Zuordnung neu.

Eingepasst wird mit einer Ähnlichkeitsabbildung (Gruppen mit Drehungen um
120°, 90° oder 60°), zusätzlich gestreckt entlang zweier senkrechter Achsen
(\*\*, xx, \*x, \*2222, 22\*, 22x, 2\*22) oder affin (o, 2222), also immer
so, dass die Gruppe erhalten bleibt.

**Vektorgrafiken: verankerte Elemente.** Ist das Bild ein SVG, liest tiler seine
Ecken (Enden der Stücke von Pfaden, Linien und Vielecken, Ecken von Rechtecken,
Mittelpunkte von Kreisen und Ellipsen) und geraden Kanten, mit allen
Transformationen und der viewBox. Die Werkzeuge rasten darauf ein: Ein
Drehzentrum auf einer Ecke, eine Verschiebung oder Gleitachse von Ecke zu Ecke
und eine Spiegelachse entlang einer Kante sind **verankert** (kleines dunkles
Quadrat statt Griff). Ihre Lage gilt als exakt: Sie werden nie verschoben, weder
von Hand noch beim Einpassen. Der Orbifold richtet sich genau nach ihnen, von Hand
gezeichnete Elemente bestimmen nur, was die verankerten offenlassen. Passt kein
Orbifold der Gruppe genau zu den verankerten Elementen (über das Runden der
Koordinaten hinaus), wird die Gruppe zurückgewiesen. »Am SVG einrasten« unter
den Werkzeugen (Taste E) schaltet das Einrasten aus, gedrückte Alt-Taste schaltet
es vorübergehend um.

**Konstruktionen annotieren.** »Datei → In der Analyse annotieren« gibt die
Konstruktion als Bild in die Analyse, so wie ihre Datei sie zeigt; eine
gespeicherte `.construction.svg` lässt sich dort auch mit »Foto öffnen« laden oder
hineinziehen. Eingerastet wird dann nicht an der Zeichnung, sondern an der
Konstruktion selbst, die in den Metadaten der Datei steckt: an ihren Punkten (auch
Schnittpunkten) und Kreismittelpunkten genau so, wie tiler sie berechnet, und an
ihren Geraden ohne Ende, auch jenseits des Bildrands. Was ausgeblendet ist, rastet
nicht ein. Im Menü »Ansicht« steht dann, welche Gruppen der Konstruktion gezeigt sind
und ob die Namen ihrer Punkte: Ein Umschalten ändert nur das CSS im `<style>` des Bildes – auch im
Mosaik, das den Inhalt übernimmt –, alles andere, auch was ein Grafikprogramm
hinzugefügt hat, bleibt, wie es ist. Die Annotation gehört zur Analyse, nicht zur
Konstruktion.

### 2. Prüfen, ob die eingezeichnete Symmetrie stimmt

![Prüfung: Abweichung zwischen Bild und Orbifold](docs/pruefung.jpg)

Im Menü **Ansicht**:

- **Bild: aus dem Orbifold** setzt das Bild nur aus dem Inhalt des
  eingepassten Orbifolds neu zusammen.
- **Bild: Abweichung** zeigt rot, wo das vom Original abweicht.

Dazu nennt tiler eine Zahl und ein Urteil, im Vergleich mit dem gegen sich
selbst verschobenen Bild. Im Bild oben passt die Gruppe \*442 mit 1 %
Abweichung; rot bleiben nur feine Kanten.

### 3. Den Orbifold eines Mosaiks in 3D ansehen

![Orbifold: das Foto als Kissen](docs/orbifold.jpg)

1. In der Analyse den Orbifold einpassen, wie in Beispiel 1.
2. Zum Reiter **Orbifold** wechseln.

Der ausgeschnittene Bildinhalt wird zum Körper gefaltet oder gerollt, hier
zu einem Kissen. Jede Gruppe hat ihren eigenen Körper: Kegel, Zylinder,
Tetraeder, Möbiusband und mehr (siehe [Der Orbifold als
Körper](#der-orbifold-als-körper)).

- Linksziehen dreht, rechts ziehen verschiebt, Scrollen zoomt.
- **Markierungen** zeigen, welche Kanten zusammengeklebt sind (gleiche
  Striche) und wo die Drehpunkte liegen (farbige Kugeln).

### 4. Einen Orbifold bemalen und daraus ein Muster machen

![Malen auf dem Kegel 4*2](docs/malen.jpg)

1. Im Modus **Orbifold** in der Gruppentabelle rechts oben eine Gruppe anklicken. Es erscheint
   ein leerer, weißer Orbifold.
2. Den **Pinsel** wählen (Taste B, oder Shift gedrückt halten) und auf den
   Körper malen; Farbe und Breite stehen unter dem Pinsel. Jeder Strich setzt
   sich über die Klebekanten fort, ⌘Z nimmt ihn zurück.
3. Im Reiter **Generierung** erscheint die Malerei als Muster. Dort lässt
   sich ebenso malen, und zwar unverzerrt: Die Ebene ist das, was eine Ameise
   sähe, die über den Orbifold läuft. Über eine verklebte Kante geht es auf der
   anderen Seite weiter, an einem Spiegel sieht sie die gespiegelte
   Fortsetzung. Jeder Strich erscheint sofort in allen Kopien und auf dem
   Körper. Die Pinselbreite ist ein Anteil der Orbifold-Größe und
   bedeutet auf dem Körper und in der Ebene, bei jedem Zoom, dasselbe.

Das **Mosaik**, also Symmetriegruppe, Inhalt und Malerei, bleibt beim
Neuladen erhalten. »Mosaik speichern« (⌘S) legt es als Bild ab, z. B.
`fliesen.★442.tiling.png` (`*` wird als `★` geschrieben): eine nahtlose
Kachel des Musters mit der Malerei, die jeder Bildbetrachter zeigt und die
sich als Hintergrund aneinanderreihen lässt. Die genaue Symmetriegruppe steckt
zusätzlich als Text in der Datei. Geht der verloren, etwa nach dem Bearbeiten
in einem Bildprogramm, liest tiler die Gruppe aus dem Dateinamen (nicht bei
o und 2222, deren Kachel schief ist). »Mosaik als SVG speichern« legt
dieselbe Kachel als Vektorgrafik ab (`fliesen.★442.tiling.svg`): Das Bild
ist eingebettet, die Malerei bleibt als Pfade erhalten, und das ganze Mosaik
steckt in der Datei. Beim Öffnen sind die Striche wieder Striche statt
eingebrannter Pixel. »Mosaik öffnen …« oder Hineinziehen lädt beide Formate wieder. Jede
Änderung am Mosaik, auch ein Gruppenwechsel, lässt sich mit ⌘Z rückgängig
machen.

### 5. Das Muster exportieren

![Generierung: eine Malerei unter der Gruppe 632](docs/generierung.jpg)

Die **Generierung** zeigt das Mosaik als Muster, das die Ebene füllt. Man
wählt den Ausschnitt (Ziehen, Scrollen) und die Auflösung; mit dem Pinsel
(B) malt man auf das Muster wie auf den Körper. Die Ebene ist eine
Vektorgrafik (SVG) und bleibt bei jedem Zoom scharf. »PNG …« und »SVG …«
(auch im Menü »Datei«) speichern den sichtbaren Ausschnitt: als PNG in der
gewählten Auflösung, so fein wie der Inhalt des Mosaiks, oder als SVG, exakt,
mit eingebettetem Bild und der Malerei als Pfaden.

Ist die Vorlage der Analyse selbst ein **SVG**, bleibt sie durchgehend eine
Vektorgrafik: Das Mosaik übernimmt den Ausschnitt um den Fundamentalbereich
mit den Originalpfaden, nicht als Rasterbild. Die Ebene, der SVG-Export und
die `.tiling.svg`-Datei bleiben so bei jeder Vergrößerung scharf. Gerastert
wird erst dort, wo es nicht anders geht: für den Körper in 3D und für PNG.

### 6. Konstruieren mit Zirkel und Lineal

Der Modus **Konstruktion** ist ein eigenes Blatt, unabhängig vom Mosaik.
**Lineal** (L) zieht die Gerade durch zwei Punkte, **Zirkel** (K) den Kreis um
einen Punkt durch einen zweiten: zweimal klicken oder ziehen. **Punkt** (P)
setzt einen freien Punkt oder den Schnittpunkt zweier Linien; Lineal und
Zirkel legen fehlende Punkte ebenso an. **Schnitt** (S) nimmt zwei Geraden oder
Kreise und erzeugt alle ihre Schnittpunkte. Mit **Auswahl** (V) zieht man die
freien Punkte, und alles Abhängige folgt.

Dasselbe Werkzeug wählt Elemente aus: mit einem Klick (noch einmal am selben Ort
nimmt das nächste, das dort liegt), mit einem Rechteck – auch im Graphen –, oder in der Liste.
Shift ergänzt; in der Liste nimmt Shift alle Zeilen bis zur angeklickten, ⌘/Strg eine einzelne. Das Rechteck nimmt Punkte und Kreise, die ganz darin liegen, und
Geraden, wenn ihre beiden Punkte darin liegen. Ausgewählte freie Punkte bewegen
sich zusammen. Mit der Auswahl lässt sich der Graph umbauen:

- **Löschen** (Entf) entfernt die Elemente und alles, was davon abhängt.
- **Herauslösen** (⇧Entf) entfernt nur die Elemente selbst: Ein Schnittpunkt wird
  ein freier Punkt an derselben Stelle; bei einer Geraden oder einem Kreis
  werden die Schnittpunkte darauf frei. Alles Übrige bleibt, wo es ist.
- **Anbinden** (B) ist die Umkehrung: Ein freier Punkt wird zu einem Schnittpunkt
  oder durch einen vorhandenen Punkt ersetzt. Als Ziel kommt alles in Frage,
  was nicht selbst auf ihm aufbaut.

Rechts stehen **Gruppen und Kacheln**, der **Graph** und die **Schritte**; alle
drei lassen sich einklappen.
Im Graphen zeigen die Pfeile von jedem Element auf das, woraus es gebaut ist;
die freien Punkte liegen unten. Ist er offen, trägt die Zeichnung dieselben
Farben. Zeigt man auf ein Element, wird es an allen drei Orten hervorgehoben.

**Ausblenden** (H) räumt Hilfslinien weg: Es teilt die ausgewählten Elemente der
Gruppe »konstruktionshelfer« zu, die ausgeblendet ist. Noch einmal H auf dieselben
Elemente holt sie zurück, ⇧H zeigt oder verbirgt die ganze Gruppe. Ausgeblendetes
lässt sich in der Zeichnung nicht treffen; im Graphen und in der Liste bleibt es
blass stehen, und zeigt man dort darauf oder wählt es aus, erscheint es auch in
der Zeichnung.

**Gruppieren** (G) fasst Elemente zu einer Gruppe zusammen: anklicken oder
einrahmen, dann benennen. Ein Element kann in mehreren sein. Die Leiste
»Gruppen und Kacheln« zeigt sie alle.
Das Häkchen teilt die Auswahl einer Gruppe zu, das Auge blendet sie aus, ein
Klick auf den Namen wählt ihre Elemente aus, und »⋯« öffnet Name, Farbe und
Strichart. Ausgeblendet ist ein Element, wenn eine seiner Gruppen es ist; bei
mehreren Farben gilt die der untersten Gruppe.

**Kacheln** sind keine Konstruktionsschritte, sondern werden aus der fertigen
Konstruktion ausgeschnitten: Flächen, die eine geschlossene Kette aus Strecken
(Abschnitten von Geraden) und Bögen (Abschnitten von Kreisen) umrandet. Mit dem
Werkzeug **Kachel** (M) klickt man reihum die Ecken an. Zur nächsten Ecke führt eine
Strecke; fehlt ihre Gerade, entsteht sie als Hilfslinie. Klickt man vorher auf einen
Kreis durch die letzte Ecke, führt ein Bogen auf der angeklickten Seite dorthin. Auch
Kanten anderer Kacheln kann man anklicken. Zurück am Anfang ist die Kachel fertig;
die Eingabetaste schliesst sie. Strecken und Bögen gehören zu ihrer Kachel: Sie
entstehen und verschwinden mit ihr.

In der Leiste »Gruppen und Kacheln« hat jede Kachel ihre Füllung und für ihre Kanten Farbe und
Linientyp; sind mehrere ausgewählt, gilt eine Änderung für alle. Kacheln lassen sich
wie alles andere gruppieren, ausblenden und mit »Anwenden« kopieren. Verschiebt man
einen Punkt so, dass ein Ende nicht mehr auf seiner Linie liegt, gibt es die Kachel in dieser Lage nicht.

Eine eigene Gruppe ist zugleich eine wiederverwendbare Konstruktion. Ihre Eingänge
sind die Punkte, auf denen sie aufbaut, ohne sie selbst zu erzeugen: Die Gruppe der
Mittelsenkrechten macht aus zwei Punkten eine Gerade. **Anwenden** (A) fügt eine
Kopie hinzu, die von anderen Punkten ausgeht. Man klickt sie der Reihe nach an;
ein Klick ins Leere setzt einen freien Punkt, und die Eingabetaste setzt die Kopie
mit freien Punkten so ab, wie die Vorschau sie zeigt. Liegt ein Schnittpunkt der
Gruppe auf einer Linie, die nicht dazugehört, kommt diese mit. Was es schon gibt,
entsteht nicht doppelt. Die Kopie gehört nicht zur Gruppe, behält aber alle anderen
(Hilfslinien bleiben also ausgeblendet), und ist danach unabhängig vom Original.
Eine Gruppe darf Kopien anderer Gruppen enthalten; so baut man sich sein Repertoire
selbst auf. Es gehört zur Konstruktion und wird mit ihr gespeichert.

»Ansicht → Namen der Punkte« (N) zeigt oder verbirgt die Namen; in der Datei steht
das als `.name { display: none }` im `<style>`.

»Konstruktion speichern« (⌘S) schreibt `name.construction.svg`: eine Zeichnung,
die jedes Grafikprogramm zeigt, mit den Konstruktionsschritten als JSON in den
Metadaten. Die Lage der freien Punkte liest tiler beim Öffnen aus der
Zeichnung; dort verschobene Punkte sind also auch in der Konstruktion
verschoben. Ebenso getrennt sind Gruppen und Aussehen: Welche Elemente zu einer
Gruppe gehören, steht als `tags` bei den Schritten; wie sie aussieht, als CSS im
`<style>` der Zeichnung (`.tag-konstruktionshelfer { display: none }`). Kacheln haben im JSON einen eigenen
Abschnitt `tiles` neben den Schritten (`steps`): Jede nennt in `boundary` der Reihe nach ihre Strecken und Bögen
(`on`: ihre Linie, `from`, `to`; Bögen im Uhrzeigersinn). Füllung und Linientyp stehen als
CSS-Regel für die Kachel im `<style>` (`#T1 { fill: … }`). Speichert ein Programm die Datei ohne Metadaten, bleibt nur die
Zeichnung übrig.

## Bedienung auf einen Blick

| | Maus und Tasten |
|---|---|
| alle Modi | Scrollen verschiebt, ⌘/Strg + Scrollen zoomt, F passt die Ansicht ein; die Menüs zeigen nur, was im aktiven Modus etwas tut |
| Werkzeuge | Taste kurz antippen schaltet das Werkzeug ein oder aus, gedrückt halten nur solange gehalten; ohne Werkzeug verschiebt bzw. dreht Ziehen die Ansicht |
| Analyse | V Auswahl (Klick, Shift-Klick, Rechteck aufziehen; erneuter Klick auf dieselbe Stelle wechselt zum nächsten Element darunter; die Auswahl bestimmt den Orbifold), T Verschiebung, D Drehzentrum (2/3/4/6 = Ordnung), S Spiegel, G Gleitachse, E Einrasten am SVG an/aus (Alt gedrückt: vorübergehend umgekehrt), ⌘A alle auswählen, Entf löscht die Auswahl, Esc hebt die Auswahl auf, Leertaste+Ziehen verschiebt die Ansicht, ⌘Z rückgängig, »Ansicht → Platzierungshilfe« wählt die Vorschau beim Platzieren. »Bearbeiten → Alle Elemente löschen« beginnt von vorn. |
| Orbifold | Ziehen dreht, B Pinsel (oder Shift halten), rechte Maustaste verschiebt, ⌘Z / ⇧⌘Z macht Änderungen am Mosaik rückgängig bzw. wiederholt sie |
| Generierung | Ziehen verschiebt die Ansicht, mit dem Pinsel (B, oder Shift halten) malt es; Leertaste+Ziehen verschiebt dann |

## Hintergrund

### Symmetriegruppen und Conway-Notation

Ein periodisches Muster hat Verschiebungen in zwei Richtungen als Symmetrie,
dazu je nach Muster **Drehungen** um 180°, 120°, 90° oder
60°, **Spiegelungen** und **Gleitspiegelungen** (spiegeln und dabei
verschieben). Die Gesamtheit dieser Symmetrien ist die Symmetriegruppe. Es gibt
genau 17 Möglichkeiten.

tiler schreibt sie in der **Orbifold-Notation von Conway**, daneben steht der
kristallographische Name (z. B. p4m):

| Zeichen | Bedeutung |
|---|---|
| Ziffer n vor dem \* | ein Drehzentrum der Ordnung n, durch das kein Spiegel geht (Kegelspitze) |
| \* | ein Spiegel(rand) |
| Ziffer n nach dem \* | eine Ecke, in der sich n Spiegel treffen (Spiegelecke) |
| x | eine Gleitspiegelung, die keinen Spiegel kreuzt |
| o | nur Verschiebungen |

Beispiel: **\*442** heißt Spiegel, an denen sich Ecken mit 4, 4 und 2 Spiegeln
bilden. Jedes Zeichen hat einen Preis (n → (n−1)/n, \*n → (n−1)/2n, \* und x
→ 1, o → 2), und bei jedem ebenen Muster ergibt die Summe genau 2.
Mathematisch ist die Summe 2 die Bedingung, dass der Orbifold flach ist
(Euler-Charakteristik 0), siehe Conway & Huson, *The Orbifold Notation for
Two-Dimensional Groups* (2002).

### Fundamentalbereich: Voronoi oder Orbifold

Der **Fundamentalbereich** D ist ein Stück der Ebene, dessen Kopien unter
allen Symmetrien die Ebene genau einmal bedecken. tiler verwendet einen
standardisierten Fundamentalbereich, den **Orbifold**: Spiegel bilden den
Rand, Drehzentren und Spiegelecken die Ecken, und die übrigen Kanten sind
paarweise verklebt. Seine Form ist durch die Gruppe festgelegt. In der Analyse
entscheidet die Zuordnung, wo er liegt: Jede Ecke und Kante hat einen
Buchstaben, und man sagt, auf welchem eingezeichneten Element sie liegt.

### Der Orbifold als Körper

Der Orbifold ist der Fundamentalbereich mit seinen Verklebungen, also die
Ebene »geteilt durch die Gruppe«. tiler baut ihn als Körper:

| Gruppe | Körper | unverzerrt? |
|---|---|---|
| \*2222, \*442, \*333, \*632 | der Bereich selbst, flach, Rand ganz aus Spiegeln | ja |
| \*\* | Zylinder, beide Ränder Spiegel | ja |
| 4\*2, 3\*3, 2\*22 | Kegeltüte um die Kegelspitze, Rand Spiegel | ja |
| 442, 632, 333 | Kissen: der Bereich gefaltet, Kegelspitzen als Ecken | ja (flach), aufgebläht leicht gedehnt |
| 22\* | Tasche, offen entlang des Spiegels | wie Kissen |
| 2222 | Tetraeder, die vier Ecken sind die vier Arten von 2-Zentren | ja |
| o | Torus (Donut) | nein |
| \*x | Möbiusband, Rand Spiegel | nein |
| xx | Kleinsche Flasche (durchdringt sich selbst) | nein |
| 22x | Kreuzhaube = projektive Ebene, mit zwei Kegelspitzen | nein |

Die unverzerrten Körper entstehen durch Rollen oder Falten, wie bei Papier.
Für die anderen gibt es im Raum keine unverzerrte Form, beim Torus etwa wäre
außen zu wenig und innen zu viel Fläche. tiler zeigt sie trotzdem und nennt
den Dehnungsbereich der Textur.

**Torus:** Bei der Gruppe o (nur Verschiebungen) ist der Orbifold ein
Parallelogramm, dessen gegenüberliegende Seiten verklebt sind – ein Torus, wie
eine Spielwelt, in der man rechts hinaus- und links wieder hineinläuft.

**Freiheitsgrade:** Stetig verschieben lässt sich die Textur nur, wo eine
Richtung von allen Symmetrien respektiert wird. Das ist bei o, \*\*, \*x und xx
der Fall, dort gibt es einen Regler. Bei allen Gruppen mit Drehzentren oder
Spiegeln in mehreren Richtungen ist die Lage starr.

### Wie tiler rechnet

- **Isometrien** sind affine Abbildungen p ↦ M·p + t (`src/geometry/isometry.ts`).
- **Der Orbifold-Patch ist der Zustand** (`src/groups/patch.ts`): ein
  Vieleck, dessen Kanten Spiegel sind oder paarweise verklebt (durch Drehung,
  Verschiebung oder Gleitspiegelung). Nach dem Polygonsatz von Poincaré
  erzeugen diese Verklebungen die Gruppe; `check` prüft das (Partner, Längen,
  Winkelsummen der Eckenzyklen, Conway-Symbol, Euler-Charakteristik). Ein
  Gitter braucht es dafür nicht:
  - **Kopien** entstehen durch Fluten: von der Kopie unter einem Punkt aus
    über die Kanten in die Nachbarkopien, so weit ein Ausschnitt reicht.
  - **Symmetrieelemente** in einem Ausschnitt sind die Bilder der Ecken
    (Drehzentren), Spiegelkanten und Gleitachsen des Patches unter den Kopien.
  - **Verschiebungen** werden nur abgeleitet, wo man sie braucht: Torus,
    nahtlose Kachel, Tetraeder und Maßstab der Prüfung.
  - **Normalform:** Schwerpunkt im Ursprung, Beginn an einer Ecke höchster
    Ordnung. Wo der Orbifold im Foto lag, gehört nicht zum Mosaik.
- **Die 17 Gruppen** (`src/groups/table.ts`): je Name, Standard-Patch und
  ausdrücklich die Symmetrieelemente (Drehzentren an Ecken, Spiegelkanten,
  Gleitachsen, Verschiebungen), dazu die erlaubte Verformung. Tests prüfen,
  dass die Angaben zum Patch passen. Conway-Notation und Preisprobe stehen in
  `src/groups/notation.ts`.
- **Einpassen** (`src/analysis/fit.ts`): Die Vorlage einer Gruppe ist ihr Patch aus der
  Tabelle, mit zuordenbaren Merkmalen: Ecken (Drehzentren), Spiegelkanten, und
  je Paar verklebter Kanten die Gleitspiegelung (Achse und Gleitvektor) bzw.
  die Verschiebung, die es verklebt. Welche Gruppen zu den ausgewählten
  Elementen passen, entscheidet nur deren Art (Drehordnung, Spiegel,
  Gleitachse, Verschiebung), nie die Lage. Die Abbildung von der Vorlage ins
  Bild ist eine Ausgleichsrechnung über die Zuordnung: Punkte auf Punkte,
  Geraden auf Geraden, Vektoren auf Vektoren. Ob sie festliegt, zeigt der
  Rang der Jacobi-Matrix; Verschiebungen, die die Gruppe nicht ändern
  (o, \*\*, xx, \*x), werden festgehalten. Müsste ein Element um mehr als
  10 % der Orbifoldgröße wandern, ist es ein Widerspruch. Ergebnis ist der
  Patch, ins Bild abgebildet.
- **Körper** (`src/space/bodies.ts`): Rollen und Falten des Patches. Für \*x, xx und
  22x werden Standardformen über einem Rechteck verwendet, das so aus dem
  Muster geschnitten ist, dass seine Kanten passend verklebt sind.
- **Prüfung am Bild** (`src/analysis/deviation.ts`): den Inhalt des Patches in seine
  Kopien legen (geflutet, bis sechs Perioden um den Patch) und die mittlere
  Farbdifferenz zum Original bilden. Als Maßstab dient das gegen sich selbst
  verschobene Bild.
- **Malen** (`src/space/orbifold3d.ts`): Ein Strahl vom Mauszeiger trifft den
  Körper, und über die Texturkoordinate kommt man zurück zum Punkt im Muster.
  Striche werden in Musterkoordinaten gespeichert und unter allen
  Gruppenelementen gezeichnet.

Getestet wird u. a. für alle 17 Gruppen, dass der Orbifold aus der
Zuordnung wiedergefunden wird, auch auf dem Beispielblatt mit Klickrauschen, dass die
Kopien eines Patches die Ebene lückenlos und ohne Überlappung pflastern, dass
die Tabelle mit ihren Patches übereinstimmt, dass die Körper unverzerrt sind
(bzw. verklebte Kanten im Raum aufeinanderliegen) und dass das Mosaik nicht
davon abhängt, wo der Orbifold im Foto lag.

## Entwicklung

Gebraucht wird [Node.js](https://nodejs.org) (Version in `.nvmrc`).

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest
npm run typecheck
npm run build     # statische Dateien nach dist/
npm run preview   # den Build lokal ansehen
npm run beispiele # Beispielblatt der 17 Gruppen und Testdaten neu zeichnen
```

Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht.

Die Ordner hängen nur in eine Richtung voneinander ab: `geometry` →
`groups` → `analysis`, `mosaic`, `generate` → `space` → `ui`. Bis
einschließlich `groups` und die Logik in `analysis` und `mosaic` ist alles
ohne DOM; die Tests liegen in denselben Ordnern.

Die Pakete in `src/core/` sind der Kern ohne Oberfläche, so geschrieben, dass
er sich in andere Sprachen übertragen lässt: reine Funktionen über einfache
JSON-Daten, Fehler als Werte. Die öffentlichen Funktionen stehen in
`index.ts`, die Datentypen in `types.ts`. Dafür sorgen
`src/core/tsconfig.json` (kein DOM), `tests/core/boundaries.test.ts` (keine
Importe von außerhalb) und `tests/core/docs.test.ts` (jeder Export ist
beschrieben). Die JSON-Dateien in `tests/fixtures/construct/` (Konstruktion,
Platzierung, erwartete Werte) prüfen jede Implementierung, in welcher Sprache
auch immer; `tests/fixtures/construct-edits/` tut dasselbe für das Umbauen,
`tests/fixtures/construct-tiles/` für Kacheln.

**Dokumentation im Browser:** `npm run dev`, dann `/api.html`. Die Seite liest
die Kommentare direkt aus dem Quelltext.

| Datei | Inhalt |
|---|---|
| `src/core/construct/` | Konstruktionen mit Zirkel und Lineal: Schritte, Auswertung, Prüfung, SVG |
| `src/construct/` | der Modus Konstruktion: Werkzeuge und Zeichnung (`editor.ts`), Graph (`graphview.ts`), Gruppen (`groups.ts`), Kacheln (`tiles.ts`), Dateien (`files.ts`) |
| `src/shared/` | von mehreren Modi genutzt: Verlauf (`history.ts`), Speichern-Dialog (`savefile.ts`) |
| `src/apidoc/`, `api.html` | die Dokumentation der Kern-Pakete als Seite |
| `src/geometry/` | Isometrien (`isometry.ts`), Vielecke (`polygon.ts`), Bildschirm ↔ Muster (`view.ts`) |
| `src/groups/patch.ts` | der Orbifold-Patch: Prüfung, Fluten, Symmetrieelemente, Verschiebungen, Normalform |
| `src/groups/table.ts`, `src/groups/notation.ts` | die 17 Gruppen; Conway-Notation, Preisprobe |
| `src/groups/domain.ts`, `src/groups/marks.ts` | der Patch als Zeichnung: Kantenpaare, Klassen der Ecken, Farben, Markierungen |
| `src/analysis/` | vom Foto zum Patch: gezeichnete Elemente (`scene.ts`), Einpassen (`fit.ts`), Prüfung am Bild (`deviation.ts`), Zeichnen (`draw.ts`) |
| `src/mosaic/` | der Programmzustand: Mosaik, Verlauf, Dateiformat (`mosaic.ts`), Speichern (`mosaicio.ts`), Daten im PNG (`pngtext.ts`), Inhalt als Bild und Kachel (`picture.ts`, `cell.ts`), das Mosaik als SVG (`svg.ts`) |
| `src/generate/generate.ts` | Generierung: Muster, Malen auf der Ebene, Export |
| `src/generate/plane.ts` | die Ebene der Generierung als SVG auf dem Bildschirm (Ansicht, laufender Strich) |
| `src/space/` | Orbifold-Modus: 3D-Ansicht, Torus, Malen (`orbifold3d.ts`), Körper (`bodies.ts`) |
| `src/ui/` | Start, Modi und Bedienung (`main.ts`), Vorlage und Gruppentabelle (`analysis-ui.ts`, `mosaic-ui.ts`), Menüleiste, Werkzeuglisten, Anordnung der Bereiche |
| `scripts/ornamentgruppen.ts` | zeichnet das Beispielblatt und die Testdaten dazu |
| `docs/tutorial.md` | Tutorial: Analyse von pg und pgg Schritt für Schritt |
| `tests/` | Tests (Vitest) |

## Lizenz

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): Nutzen,
weitergeben und verändern ist für nicht-kommerzielle Zwecke erlaubt, mit
Namensnennung (»tiler« von Linus Meienberg, mit Link auf dieses Repository).
Volltext in [LICENSE](LICENSE).

Ausgenommen sind die Beispielfotos (`.jpg`) in `public/beispiele/`: Sie stehen unter
ihren eigenen freien Lizenzen (CC BY bzw. CC BY-SA), siehe
[NACHWEIS.md](public/beispiele/NACHWEIS.md).
