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

Dafür gibt es fünf Ansichten, umschaltbar oben links. Jede lädt und gibt aus,
was die nächste braucht, als SVG-Datei mit den Daten in den Metadaten:

| Ansicht | wofür | lädt | gibt aus |
|---|---|---|---|
| **Konstruktion** | Muster mit Zirkel und Lineal konstruieren | `.construction.svg` | `.construction.svg` |
| **Symmetrie** | Symmetrieelemente einzeichnen, Symmetriegruppe und Orbifold bestimmen | Foto, SVG oder Konstruktion | `.orbifold.svg` |
| **Orbifold** | den Orbifold als Fläche in 3D ansehen und bemalen | `.orbifold.svg` | `.orbifold.svg` |
| **Parkettierung** | den Orbifold über die Ebene ausbreiten und darauf Kacheln und Bänder zeichnen | `.orbifold.svg` | `.tile.svg`, `.band.svg` |
| **Mosaik** | Kacheln und Bänder zum Mosaik zusammensetzen, den Rapport festlegen | `.tile.svg`, `.band.svg` | `.mosaic.svg`; Rapport und Mosaik als SVG oder PNG |

Beim Speichern wählt man den Namen, die Endung steht fest. In Chrome und Edge
geschieht das im Speicherdialog des Systems. Safari und Firefox lassen Webseiten
diesen Dialog nicht öffnen: Dort fragt tiler selbst nach dem Namen, und die Datei
landet im Download-Ordner.

Symmetrie, Orbifold und Parkettierung arbeiten am selben **Orbifold**: einer
Symmetriegruppe, dem **Motiv** in ihrem Fundamentalbereich und der Malerei darauf.
Rechts oben ist er immer zu sehen, flach und mit seiner Gruppe. In der Ansicht
Symmetrie stehen darunter alle 17 Gruppen als Tabelle: Spalten nach der höchsten
Drehordnung (1, 2, 3, 4, 6), Zeilen ohne Spiegelung, nur mit Gleitspiegelung und
mit Spiegeln. Die aktuelle Gruppe ist blau.

Es gibt keinen Server: Bilder und Zeichnungen verlassen den Rechner nicht.

## Anwendungsbeispiele

### 1. Die Symmetrie eines Mosaiks bestimmen

![Symmetrie: der Orbifold von 22x, eingepasst in das Muster pgg](docs/analyse.jpg)

Eine ausführliche Anleitung mit Bildern zu jedem Schritt steht im
**[Tutorial](docs/tutorial.md)**.

1. In der Ansicht **Symmetrie** ein Foto laden (»Bild öffnen …« oder Datei
   hineinziehen). Das Menü **Beispiele** lädt
   - »Die 17 Ornamentgruppen«, ein Blatt mit einem Muster zu jeder Gruppe
     (`public/beispiele/ornamentgruppen.svg`, von tiler selbst gezeichnet,
     siehe `npm run beispiele`);
   - Fotos von Fliesenmosaiken der Alhambra (Bildnachweise in
     [public/beispiele/NACHWEIS.md](public/beispiele/NACHWEIS.md)).

   **Datei → Neu** beginnt mit einem leeren Arbeitsbereich. Ein anderes Bild
   beginnt ohne die Elemente und die Gruppe des vorigen (⌘Z holt sie zurück);
   dasselbe Bild erneut geladen behält sie.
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
   Gruppen aus, die diese Elemente nicht haben können (der Tooltip sagt, warum). Ein Drehzentrum
   auf einer ausgewählten Spiegelachse ist eine Spiegelecke: Ein 4-Zentrum, in dem sich Spiegel
   treffen, lässt *442 zu, aber nicht 4*2. Bleibt eine übrig,
   ist sie gewählt, sonst wählt man eine per Klick.
4. Der Orbifold der Gruppe erscheint im Bild, mit Buchstaben: Ecken
   (A, B …) sind Drehzentren, Kanten (a, b …) Spiegel oder paarweise verklebt,
   durch eine Gleitspiegelung oder eine Verschiebung. Verklebte Kanten tragen
   ihren Buchstaben an einem Pfeil, der zeigt, wie man das Element im Bild
   einzeichnet: grün auf der gestrichelten Gleitachse, so lang wie der
   Gleitvektor, bzw. violett als Verschiebung von Kante zu Partnerkante. Am
   Griff in seiner Mitte lässt er sich verschieben. Die Buchstaben zieht man auf
   die Elemente im Bild; während man einen zieht, ist alles ausgegraut, worauf er
   nicht passt, und nur auf ein passendes Element lässt er sich legen. Was eindeutig ist,
   ordnet tiler selbst zu; geraten wird nichts. Mit dem ersten gezogenen
   Buchstaben sind Gruppe und Zuordnung fixiert: Ab dann bestimmen die
   zugeordneten Elemente den Orbifold, und die Auswahl lässt sich frei ändern
   (etwa um ein Element zu verschieben), ohne die Einpassung abzubrechen.
   Weitere Elemente kommen dazu, indem man einen Buchstaben auf sie zieht;
   ins Leere gezogen hebt er seine Zuordnung auf.
5. Sobald die Zuordnung den Orbifold festlegt, legt tiler ihn ins Bild
   (**eingepasst**). Die eingezeichneten Elemente werden dabei auf die genaue
   Lage korrigiert, Gruppe und ausgeschnittenes Motiv werden der Orbifold.
   Fehlt noch etwas, nennt die Orbifold-Anzeige, was. Widerspricht sich die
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

**Konstruktionen annotieren.** »Datei → Symmetrie bestimmen« gibt die
Konstruktion als Bild in die Ansicht Symmetrie, so wie ihre Datei sie zeigt; eine
gespeicherte `.construction.svg` lässt sich dort auch mit »Bild öffnen …« laden oder
hineinziehen. Eingerastet wird dann nicht an der Zeichnung, sondern an der
Konstruktion selbst, die in den Metadaten der Datei steckt: an ihren Punkten (auch
Schnittpunkten) und Kreismittelpunkten genau so, wie tiler sie berechnet, und an
ihren Geraden ohne Ende, auch jenseits des Bildrands. Was ausgeblendet ist, rastet
nicht ein. Im Menü »Ansicht« steht dann, welche Gruppen der Konstruktion gezeigt sind
und ob die Namen ihrer Punkte: Ein Umschalten ändert nur das CSS im `<style>` des Bildes – auch im
Orbifold, der das Motiv übernimmt –, alles andere, auch was ein Grafikprogramm
hinzugefügt hat, bleibt, wie es ist. Die Annotation gehört zur Symmetrie, nicht zur
Konstruktion.

In der Symmetrie und in der Parkettierung zeichnet tiler die Linien, Kreise und
Punkte einer Konstruktion selbst, in fester Grösse auf dem Bildschirm: Linien 1 px,
Punkte 2,5 px, bei jedem Zoom, mit Farben und Strichelung ihrer Gruppen. In der
Parkettierung stehen keine Namen, sie stünden in den Kopien gedreht und gespiegelt.
Die Dateien bleiben, wie sie sind: Orbifold, Export und andere Programme zeigen die
Konstruktion so, wie ihre Datei sie zeichnet.

### 2. Prüfen, ob die eingezeichnete Symmetrie stimmt

![Prüfung: Abweichung zwischen Bild und Orbifold](docs/pruefung.jpg)

Im Menü **Ansicht**:

- **Bild: aus dem Orbifold** setzt das Bild nur aus dem Inhalt des
  eingepassten Orbifolds neu zusammen.
- **Bild: Abweichung** zeigt rot, wo das vom Original abweicht.

Dazu nennt tiler eine Zahl und ein Urteil, im Vergleich mit dem gegen sich
selbst verschobenen Bild. Im Bild oben passt die Gruppe \*442 mit 1 %
Abweichung; rot bleiben nur feine Kanten.

### 3. Den Orbifold in 3D ansehen

![Orbifold: das Foto als Kissen](docs/orbifold.jpg)

1. In der Ansicht Symmetrie den Orbifold einpassen, wie in Beispiel 1.
2. Zum Reiter **Orbifold** wechseln.

Der ausgeschnittene Bildinhalt wird zum Körper gefaltet oder gerollt, hier
zu einem Kissen. Jede Gruppe hat ihren eigenen Körper: Kegel, Zylinder,
Tetraeder, Möbiusband und mehr (siehe [Der Orbifold als
Körper](#der-orbifold-als-körper)).

- Linksziehen dreht, rechts ziehen verschiebt, Scrollen zoomt.
- **Markierungen** zeigen, welche Kanten zusammengeklebt sind (gleiche
  Striche) und wo die Drehpunkte liegen (farbige Kugeln).

### 4. Einen Orbifold bemalen und ausbreiten

![Malen auf dem Kegel 4*2](docs/malen.jpg)

1. In der Ansicht **Symmetrie** in der Gruppentabelle eine Gruppe anklicken (ohne
   Bild). Es entsteht ein leerer, weißer Orbifold.
2. In der Ansicht **Orbifold** den **Pinsel** wählen (Taste B, oder Shift gedrückt
   halten) und auf den Körper malen; Farbe und Breite stehen unter dem Pinsel.
   Jeder Strich setzt sich über die Klebekanten fort, ⌘Z nimmt ihn zurück.
3. In der Ansicht **Parkettierung** erscheint der Orbifold über die Ebene
   ausgebreitet: an einer verklebten Kante geht es auf der anderen Seite weiter,
   an einem Spiegel gespiegelt.

Der **Orbifold** besteht aus Symmetriegruppe, Motiv und Malerei. tiler behält beim
Neuladen nichts, auch ihn nicht: Was bleiben soll, speichert man als Datei. »Orbifold speichern …« (⌘S) schreibt ihn als `name.p4m.orbifold.svg`: der
Name ist der des Bildes, dazu das kristallographische Symbol der Gruppe. Die Datei ist eine Zeichnung, die jedes
SVG-Programm zeigt, und klar gegliedert:

- `<metadata id="tiler-orbifold">`: der Orbifold als JSON (Gruppe mit Patch und
  Verklebung, Lage des Motivs, Malerei);
- `<g id="orbifold-motif">`: das Motiv mit der Malerei, auf den Patch beschnitten;
  das Motiv steckt nur einmal darin (ein SVG bleibt Vektorgrafik, ein Foto ein
  eingebettetes PNG);
- `<g id="orbifold-edges">`: die Kanten des Patches, Spiegel blau, verklebte
  Kanten gestrichelt.

»Orbifold öffnen …« oder Hineinziehen lädt die Datei wieder. Jede Änderung am
Orbifold, auch ein Gruppenwechsel, lässt sich mit ⌘Z rückgängig machen.

### 5. Die Ausbreitung exportieren

![Parkettierung: eine Malerei unter der Gruppe 632](docs/generierung.jpg)

Die **Parkettierung** zeigt den Orbifold als Muster, das die Ebene füllt. Man
wählt den Ausschnitt (Ziehen, Scrollen). Die Ebene ist eine Vektorgrafik (SVG) und
bleibt bei jedem Zoom scharf. Im Menü »Datei« speichern »Als PNG exportieren« (in 1-,
2- oder 4-facher Auflösung, die Grösse in Pixeln nennt der Tooltip) und »Als SVG
exportieren« den sichtbaren Ausschnitt. »Ansicht → Fundamentalbereich zeigen«
blendet dessen Umriss ein oder aus, nur auf dem Bildschirm.

Ist die Vorlage der Symmetrie selbst ein **SVG**, bleibt sie durchgehend eine
Vektorgrafik: Der Orbifold übernimmt den Ausschnitt um den Fundamentalbereich
mit den Originalpfaden, nicht als Rasterbild. Gerastert wird erst dort, wo es
nicht anders geht: für den Körper in 3D und für PNG.

### 6. Kacheln zeichnen

In der **Parkettierung** zeichnet das Werkzeug **Kachel** (M) Kacheln auf den
ausgebreiteten Orbifold: geschlossene Umrisse aus Strecken und Kreisbögen mit
exakt bestimmten Ecken. Man klickt reihum die Ecken an. Sie rasten ein, in jeder
Kopie des Orbifolds:

- an den Ecken des Patches,
- an den Ecken des Motivs, wenn es eine Vektorgrafik ist, und an den
  Schnittpunkten seiner Linien und Kreise im Patch; ist das Motiv eine
  Konstruktion, an ihren Punkten und an allen Schnittpunkten ihrer sichtbaren
  Geraden und Kreise, so genau, wie die Konstruktion sie berechnet (ausgeblendete
  Elemente zählen nicht),
- an den Ecken schon gezeichneter Kacheln.

Klickt man vor der nächsten Ecke auf einen Kreis des Motivs, der durch die letzte
Ecke geht, wird die nächste Kante ein Bogen darauf, auf der Seite des Klicks. Die
nächste Ecke muss dann auf diesem Kreis liegen: tiler markiert die Punkte darauf,
die nahen hervorgehoben, und lässt nur sie zu.
Zurück an der ersten Ecke ist die Kachel fertig; die Eingabetaste schliesst sie mit
einer Strecke, ⌫ nimmt die letzte Ecke zurück, mit gedrückter Alt-Taste rastet
nichts ein. Eine Kachel darf über mehrere Kopien des Orbifolds reichen. Ob die
Kacheln zusammenpassen, prüft tiler nicht: das zeigt sich, wenn sie zum Mosaik
zusammengesetzt werden.

Rechts unter **Kacheln** hat jede ihre Füllung, die Farbe ihres Umrisses und dessen
Linientyp; sind mehrere ausgewählt (Werkzeug **Auswahl**, V: Klick, Shift-Klick,
⌘A), gilt eine Änderung für alle. Entf löscht, ⌘Z nimmt zurück. »Kacheln
speichern …« (⌘S) schreibt den Satz als `name.tile.svg`: eine Zeichnung mit

- `<metadata id="tiler-tiles">`: die Kacheln als JSON, mit ihren Ecken und Kanten
  (Bögen mit Mittelpunkt und Richtung) und ihrem Aussehen,
- `<style>`: das Aussehen jeder Kachel als CSS-Regel für ihre id (`#K1 { fill: … }`),
- `<g id="tiles">`: ein `<path id="K1" class="tile">` je Kachel, mit echten Bögen.

»Kacheln öffnen …« (⌘O) lädt einen Satz wieder; er ersetzt die Kacheln.

**Bänder** zeichnet das Werkzeug **Band** (N) zuerst als flache **Bandlinien**: Ecken
anklicken, sie rasten ein, ein Kreis durch die letzte Ecke gibt einen Bogen. Die
Eingabetaste beendet eine Linie, zurück an der ersten Ecke ist sie geschlossen; sie muss
es aber nicht sein. Breite, Aussehen und Kreuzungen bekommen Bänder erst im Mosaik.
»Bänder speichern …« schreibt die Linien als `name.band.svg`: die Linien als JSON in
`<metadata id="tiler-bands">`, gezeichnet als `<path class="band-line">` in
`<g id="bands">`, mit echten Bögen.

**Zusammengesetzte Kacheln und Bänder.** Kacheln und Bandlinien werden nicht von
selbst über die Ebene ausgebreitet: Eine Kachel kann über mehrere Kopien des Orbifolds
reichen, ihre Kopien würden sich dann überschneiden. Oft gehören aber Kopien
zusammen, etwa die um ein Drehzentrum, auch von verschiedenen Kacheln. Das Werkzeug
**Zusammensetzen** (G) macht daraus ein Stück:

1. Eine Kachel (oder Bandlinie) anklicken, im Bild oder in der Liste rechts: Sie ist der erste Teil und ausgewählt;
   ihre Kopien unter der Symmetriegruppe erscheinen gestrichelt.
2. Ein Klick auf eine Kopie nimmt sie dazu. Ein Klick auf eine andere Kachel (auch in der Liste) nimmt
   auch sie dazu und wählt sie aus: Jetzt erscheinen ihre Kopien. Ein Klick auf einen
   Teil wählt ihn aus, ⌫ nimmt den ausgewählten heraus.
3. Die Eingabetaste macht ab zwei Teilen eine zusammengesetzte Kachel `KG1` (ein Band
   `BG1`); Esc bricht ab.

Kacheln und Bänder bleiben dabei getrennt: Der erste Teil entscheidet, was entsteht.
Jeder Teil behält
sein Aussehen, eine Farbänderung in der Liste gilt für alle Teile; die Kacheln, aus
denen es entstand, bleiben. Im Satz stehen zusammengesetzte Kacheln als
`<g id="KG1" class="tile-group">` mit einem Pfad je Teil (`#KG1-1`, …), Bänder
ebenso. Im Mosaik sind sie ein Stück der Bibliothek und werden als eines platziert,
gedreht und gespiegelt; die Linien eines zusammengesetzten Bandes verbinden sich zu
Strängen wie alle anderen.

### 7. Ein Mosaik zusammensetzen

Die Ansicht **Mosaik** setzt Kacheln und Bänder zusammen. »Datei → Kacheln und Bänder der
Parkettierung übernehmen« legt die dort gezeichneten in die **Bibliothek** rechts,
»Kacheln und Bänder laden …« (oder Hineinziehen) gespeicherte Sätze; von dort zieht man sie ins Bild, so oft man will. Bandlinien
rasten ein wie Kacheln, mit ihren Ecken und Kanten. Kommen mehrere Ecken oder lose
Enden eines Stücks zugleich Ecken des Mosaiks (oder seiner Kopien im Rapport) nahe,
rasten alle zusammen ein: Das Stück wird als Ganzes so gedreht und verschoben, dass
sie aufeinanderliegen. Ein Paar, das nicht zu den anderen passt, bleibt aussen vor.

Erst hier werden aus Bandlinien **Bänder**: Linien, deren Enden exakt aneinanderliegen –
auch über den Rapport hinweg –, verbinden sich zu Strängen. Treffen an einer Stelle mehr
als zwei Enden zusammen, geht ein Strang dort am geradesten weiter, so dass sich die
Stränge kreuzen statt abzubiegen. Breite, Farbe und Ränder der Bänder stehen rechts unter
**Bänder**. An jeder Kreuzung liegt ein Strang oben; die **Flechtung** legt man für den
ganzen Rapport fest: Ein Klick auf eine Kreuzung legt dort den anderen Strang oben, an
allen ihren Kopien. Ohne Entscheidung liegt der Strang mit der kleineren Richtung oben.
»Abwechselnd flechten« schlägt eine Flechtung vor, bei der entlang jedes Bandes oben und
unten abwechseln; Klicks ändern sie danach. Kommt eine Kachel beim Ziehen
nahe an eine andere, rastet sie exakt ein: eine ihrer Ecken auf die nächste Ecke der
anderen, und verläuft dort eine Kante (oder die Tangente eines Bogens) bis auf 8° wie
eine Kante der anderen, wird sie genau daran ausgerichtet. Ausgewählte Kacheln
(Klick, Shift-Klick, ⌘A) zieht man zusammen; R dreht sie um 15° (Shift+R zurück),
S spiegelt sie, ⌘D verdoppelt, Entf löscht.

Den **Rapport** legt das Werkzeug **Rapport** (T) mit drei Punkten fest: den Ursprung
und die Enden zweier Verschiebungen, um die sich das Mosaik wiederholt. Seine Kopien
erscheinen blasser rundum (»Ansicht → Kopien des Rapports«). Sie sind nur Bilder der
Zelle des Rapports, nicht neu berechnet: Bearbeitet wird das Original – Kreuzungen
dreht man in der Zelle um, die Kopien folgen. Die Punkte müssen nicht
auf dem Motiv liegen: Sie rasten an Ecken ein, die Enden der Verschiebungen auch dort,
wo die Kopie eine Ecke genau auf eine Ecke des Mosaiks legt – etwa das Ende eines
Bandes auf den Anfang seiner Fortsetzung. Sonst (und mit Alt) liegen sie frei. Für die
Wiederholung zählen nur die Verschiebungen; der Ursprung legt bloss die Zelle für den
Export fest. Einen festgelegten Rapport passt man im selben Werkzeug ein, als Parallelogramm: Ursprung
und die Enden der Verschiebungen (violette Punkte) ziehen, oder eine Seite – sie
verschiebt sich parallel und rastet ein, wo sie durch eine Ecke oder ein Bandende geht.
Eine gezogene Ecke rastet an Ecken ein, sonst dort, wo eine Seite, die sie mitbewegt,
durch ein loses Bandende läuft, oder auf einer geraden Kachelkante; wo zwei solche
Linien sich schneiden, am Schnittpunkt. Die Linien erscheinen dabei gestrichelt orange.
Die Kopien folgen; ⌘Z nimmt es zurück.

Die **Naht** zeigt, ob der Rapport stimmt: Jedes lose Ende eines Bandes ist grün
markiert, wenn dort das Ende einer Kopie liegt und das Band weitergeht, sonst rot.
Die Statuszeile zählt sie. »Rapport als SVG/PNG
exportieren« schneidet die Wiederholung auf die Zelle des Rapports zu, bei einem
rechteckigen Rapport eine nahtlose Kachel; »Mosaik als SVG/PNG exportieren« zeigt
das Mosaik, wie es ist.

»Mosaik speichern …« (⌘S) schreibt `name.mosaic.svg`:

- `<metadata id="tiler-mosaic">`: die Bibliothek (Kacheln und Bandlinien), die
  Platzierungen (was, mit welcher Bewegung), das Aussehen der Bänder, die Flechtung
  (je Kreuzung ihr Ort in der Zelle des Rapports und die Richtung des oberen Strangs)
  und der Rapport als JSON;
- `<style>`: das Aussehen jeder Kachel der Bibliothek (`.tile-K1 { fill: … }`);
- `<defs>`: jede Kachel einmal, als `<path id="tile-K1">`;
- `<g id="mosaic">`: je platzierte Kachel ein `<use href="#tile-K1" transform="matrix(…)">`;
- `<g id="bands">`: darüber die Bänder, je Strang zweimal (Rand und Inneres), und in
  `<g id="band-crossings">` an jeder Kreuzung der obere Strang noch einmal.

### 8. Konstruieren mit Zirkel und Lineal

Die Ansicht **Konstruktion** ist ein eigenes Blatt, unabhängig vom Orbifold.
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

Rechts stehen **Gruppen**, der **Graph** und die **Schritte**; alle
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
»Gruppen« zeigt sie alle.
Das Häkchen teilt die Auswahl einer Gruppe zu, das Auge blendet sie aus, ein
Klick auf den Namen wählt ihre Elemente aus, und »⋯« öffnet Name, Farbe und
Strichart. Ausgeblendet ist ein Element, wenn eine seiner Gruppen es ist; bei
mehreren Farben gilt die der untersten Gruppe.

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

»Konstruktion speichern …« (⌘S) schreibt `name.construction.svg`: eine Zeichnung,
die jedes Grafikprogramm zeigt, mit den Konstruktionsschritten als JSON in den
Metadaten. Die Lage der freien Punkte liest tiler beim Öffnen aus der
Zeichnung; dort verschobene Punkte sind also auch in der Konstruktion
verschoben. Ebenso getrennt sind Gruppen und Aussehen: Welche Elemente zu einer
Gruppe gehören, steht als `tags` bei den Schritten; wie sie aussieht, als CSS im
`<style>` der Zeichnung (`.tag-konstruktionshelfer { display: none }`). Speichert ein Programm die Datei ohne Metadaten, bleibt nur die
Zeichnung übrig.

## Bedienung auf einen Blick

| | Maus und Tasten |
|---|---|
| alle Modi | Scrollen verschiebt, ⌘/Strg + Scrollen zoomt, F passt die Ansicht ein; die Menüs zeigen nur, was im aktiven Modus etwas tut |
| Werkzeuge | Taste kurz antippen schaltet das Werkzeug ein oder aus, gedrückt halten nur solange gehalten; ohne Werkzeug verschiebt bzw. dreht Ziehen die Ansicht |
| Symmetrie | V Auswahl (Klick, Shift-Klick, Rechteck aufziehen; erneuter Klick auf dieselbe Stelle wechselt zum nächsten Element darunter; die Auswahl bestimmt den Orbifold), T Verschiebung, D Drehzentrum (2/3/4/6 = Ordnung), S Spiegel, G Gleitachse, E Einrasten am SVG an/aus (Alt gedrückt: vorübergehend umgekehrt), ⌘A alle auswählen, Entf löscht die Auswahl, Esc hebt die Auswahl auf, Leertaste+Ziehen verschiebt die Ansicht, ⌘Z rückgängig, »Ansicht → Platzierungshilfe« wählt die Vorschau beim Platzieren. »Bearbeiten → Alle Elemente löschen« beginnt von vorn. |
| Orbifold | Ziehen dreht, B Pinsel (oder Shift halten), rechte Maustaste verschiebt, ⌘Z / ⇧⌘Z macht Änderungen am Orbifold rückgängig bzw. wiederholt sie |
| Mosaik | V Auswahl (ziehen, Shift-Klick, ⌘A; ein Klick auf eine Kreuzung dreht sie um), R / Shift+R dreht um 15°, S spiegelt, ⌘D verdoppelt, Entf löscht, T Rapport (drei Punkte; Ecken und Seiten ziehen passt ihn ein, die Naht grün/rot), ⌘Z / ⇧⌘Z |
| Parkettierung | V Auswahl, M Kachel, N Bandlinie (Alt: ohne Einrasten, Eingabetaste schliesst die Kachel bzw. beendet die Linie, ⌫ letzte Ecke zurück), Entf löscht, ⌘A alles, Ziehen verschiebt die Ansicht, ⌘Z / ⇧⌘Z für Kacheln und Bandlinien |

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
paarweise verklebt. Seine Form ist durch die Gruppe festgelegt. In der Ansicht Symmetrie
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
    Tetraeder und Maßstab der Prüfung.
  - **Normalform:** Schwerpunkt im Ursprung, Beginn an einer Ecke höchster
    Ordnung. Wo der Orbifold im Foto lag, gehört nicht zu ihm.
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
(bzw. verklebte Kanten im Raum aufeinanderliegen) und dass der Orbifold nicht
davon abhängt, wo der Orbifold im Foto lag.

## Entwicklung

Gebraucht wird [Node.js](https://nodejs.org) (Version in `.nvmrc`).

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # Vitest
npm run e2e       # Browsertests (Playwright), startet einen eigenen Server auf Port 5198
npm run typecheck
npm run build     # statische Dateien nach dist/
npm run preview   # den Build lokal ansehen
npm run beispiele # Beispielblatt der 17 Gruppen und Testdaten neu zeichnen
```

Jeder Push auf `main` wird getestet und auf GitHub Pages veröffentlicht.

**Browsertests.** `tests/e2e/` bedient tiler wie ein Mensch – Klicks, Tasten,
Ziehen, Dateien – und prüft, was dabei entsteht: je Ansicht die Kernabläufe
(Konstruktion bauen und speichern; Übergabe an die Symmetrie, Einrasten, Einpassen,
Widersprüche; Orbifold speichern und öffnen; Kacheln und Bandlinien in der
Parkettierung; Mosaik mit Einrasten, Rapport und Flechtung; die Menüs je Ansicht).
Jeder Test scheitert auch, wenn der Browser einen Fehler meldet. Beim ersten Mal
`npx playwright install chromium`. Sie greifen über `window.__tiler` auf Lagen in
der Ansicht zu, eine kleine Schnittstelle, die es nur im Entwicklungsserver gibt,
nicht im Build. Ob etwas *gut aussieht*, prüfen sie nicht; Fehlerbilder und ein
Mitschnitt jedes gescheiterten Tests liegen in `test-results/`.

Die Ordner hängen nur in eine Richtung voneinander ab: `geometry` →
`groups` → `analysis`, `orbifold`, `generate` → `space` → `ui`. Bis
einschließlich `groups` und die Logik in `analysis` und `orbifold` ist alles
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
`tests/fixtures/tiles/` für Kacheln, `tests/fixtures/bands/` für das Verbinden von Bandlinien und ihre Kreuzungen und
`tests/fixtures/mosaic/` für das Einrasten im Mosaik.

**Dokumentation im Browser:** `npm run dev`, dann `/api.html`. Die Seite liest
die Kommentare direkt aus dem Quelltext.

| Datei | Inhalt |
|---|---|
| `src/core/construct/` | Konstruktionen mit Zirkel und Lineal: Schritte, Auswertung, Prüfung, SVG |
| `src/construct/` | die Ansicht Konstruktion: Werkzeuge und Zeichnung (`editor.ts`), Graph (`graphview.ts`), Gruppen (`groups.ts`), Dateien (`files.ts`) |
| `src/shared/` | von mehreren Modi genutzt: Verlauf (`history.ts`), Speichern-Dialog (`savefile.ts`) |
| `src/apidoc/`, `api.html` | die Dokumentation der Kern-Pakete als Seite |
| `src/geometry/` | Isometrien (`isometry.ts`), Vielecke (`polygon.ts`), Bildschirm ↔ Muster (`view.ts`) |
| `src/groups/patch.ts` | der Orbifold-Patch: Prüfung, Fluten, Symmetrieelemente, Verschiebungen, Normalform |
| `src/groups/table.ts`, `src/groups/notation.ts` | die 17 Gruppen; Conway-Notation, Preisprobe |
| `src/groups/domain.ts`, `src/groups/marks.ts` | der Patch als Zeichnung: Kantenpaare, Klassen der Ecken, Farben, Markierungen |
| `src/analysis/` | die Ansicht Symmetrie, vom Bild zum Patch: gezeichnete Elemente (`scene.ts`), Einpassen (`fit.ts`), Ecken und Kanten eines SVG (`primitives.ts`), Prüfung am Bild (`deviation.ts`), Zeichnen (`draw.ts`) |
| `src/orbifold/` | der Orbifold: Gruppe, Motiv, Malerei und Verlauf (`orbifold.ts`), `.orbifold.svg` und Speichern (`files.ts`), Motiv als Bild (`picture.ts`, `cell.ts`), Ausbreitung als SVG (`svg.ts`) |
| `src/core/tile/` | Kacheln: Umrisse aus Strecken und Bögen, Prüfung, Pfad, Umriss, die Datei `.tile.svg` |
| `src/generate/generate.ts` | die Ansicht Parkettierung: Ausbreitung, Export |
| `src/generate/tiles.ts`, `src/generate/snap.ts` | das Kachelwerkzeug und die Kachelliste; wo es einrastet |
| `src/core/band/` | Bänder: Bandlinien aus Strecken und Bögen, Verbinden zu Strängen, Kreuzungen, die Datei `.band.svg` |
| `src/generate/banddraw.ts` | Bandlinien und Bänder mit ihren Kreuzungen auf der Zeichenfläche |
| `src/core/mosaic/` | Mosaike: Platzierungen, Bewegungen, exaktes Einrasten, Rapport, die Datei `.mosaic.svg` |
| `src/mosaic/editor.ts` | die Ansicht Mosaik: Bibliothek, Ziehen und Einrasten, Rapport, Dateien und Export |
| `src/generate/plane.ts` | die Ebene der Parkettierung als SVG auf dem Bildschirm |
| `src/space/` | die Ansicht Orbifold: 3D-Ansicht, Torus, Malen (`orbifold3d.ts`), Körper (`bodies.ts`) |
| `src/ui/` | Start, Modi und Bedienung (`main.ts`), Vorlage und Gruppentabelle (`analysis-ui.ts`, `orbifold-ui.ts`), Menüleiste, Werkzeuglisten, Anordnung der Bereiche |
| `scripts/ornamentgruppen.ts` | zeichnet das Beispielblatt und die Testdaten dazu |
| `docs/tutorial.md` | Tutorial: Symmetrie von pg und pgg Schritt für Schritt |
| `tests/` | Tests (Vitest) |
| `tests/e2e/`, `playwright.config.ts` | Browsertests (Playwright): Kernabläufe je Ansicht; `helpers.ts` für Ansichten, Menüs, Dateien und Lagen |
| `docs/nutzertest.md` | wie ein Agent ohne Kenntnis des Codes tiler ausprobiert, als Ersatz für Rückmeldungen von Nutzern |

## Lizenz

[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): Nutzen,
weitergeben und verändern ist für nicht-kommerzielle Zwecke erlaubt, mit
Namensnennung (»tiler« von Linus Meienberg, mit Link auf dieses Repository).
Volltext in [LICENSE](LICENSE).

Ausgenommen sind die Beispielfotos (`.jpg`) in `public/beispiele/`: Sie stehen unter
ihren eigenen freien Lizenzen (CC BY bzw. CC BY-SA), siehe
[NACHWEIS.md](public/beispiele/NACHWEIS.md).
