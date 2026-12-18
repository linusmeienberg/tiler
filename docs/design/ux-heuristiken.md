# UX-Überprüfung nach Nielsens Heuristiken

**Stand:** 1. Dezember 2026 · **Beteiligte:** Linus, Claude · **Status:** in Arbeit

## Zweck

tiler soll für Menschen ohne Mathe-Hintergrund verständlich und angenehm
bedienbar werden. Bevor wir Freunde testen lassen (lautes Denken, 3–5
Personen), prüfen wir die App selbst anhand der 10 Usability-Heuristiken von
Jakob Nielsen. Wir beheben das Offensichtliche, damit die Tests die
schwierigeren Probleme zeigen.

## Vorgehen

1. Jede Heuristik einzeln durchgehen. Beide notieren Beobachtungen, mit Ort in
   der App und Schweregrad.
2. Beobachtungen abgleichen: bestätigen, verwerfen oder ergänzen.
3. Pro Heuristik eine Entscheidung festhalten: beheben (mit Maßnahme),
   zurückstellen oder bewusst so lassen (mit Begründung).
4. Am Ende die Befunde nach Schweregrad sortieren und in kleinen Schritten
   umsetzen.

**Schweregrad** (nach Nielsen):

| Grad | Bedeutung |
|---|---|
| 0 | kein Usability-Problem |
| 1 | kosmetisch, nur beheben, wenn Zeit ist |
| 2 | gering, niedrige Priorität |
| 3 | schwer, wichtig zu beheben |
| 4 | Katastrophe, muss vor den Tests behoben sein |

## Für wen

| Person | Ziel | Vorwissen |
|---|---|---|
| **Die Neugierige** | »Welche Symmetrie hat mein Fliesenfoto?« | keine Mathematik, kennt Bildbearbeitung |
| **Der Gestalter** | ein eigenes Muster malen und speichern | Grafik-Programme, keine Gruppentheorie |
| **Die Mathe-Interessierte** | Orbifolds und Conway-Notation verstehen | Grundlagen der Geometrie |

Die ersten beiden sind die eigentliche Zielgruppe der Tests.

## Leitlinien

Aus dem Abgleich abgeleitete Grundsätze. Jede Änderung an der Oberfläche soll
sich an ihnen messen lassen.

**L1 · Ein Zustand »Mosaik«, immer sichtbar, speicherbar.**
Das Programm hat einen gemeinsamen Arbeitsstand, das **Mosaik**. Es besteht aus

- der **Symmetriegruppe**: noch offen, aus der Analyse ermittelt oder gewählt;
- dem **Inhalt des Orbifolds**: leer, Ausschnitt aus einem Foto, Motiv,
  Malerei.

Alle drei Ansichten arbeiten auf diesem Mosaik, statt Inhalte nur
weiterzureichen. Ein festes Bedienelement zeigt in jeder Ansicht Gruppe und
Inhalt an, auch ausdrücklich, wenn etwas noch nicht festgelegt oder leer ist.
Das Mosaik lässt sich als Datei **speichern und laden**.
*Betrifft u. a. 1.1, 1.2, 3.1, 3.2, 3.3, 4.1.*

**L2 · Werkzeuge in einer Werkzeugliste.**
Bietet eine Ansicht mehrere Werkzeuge, stehen sie in einer Werkzeugliste. Für
jedes Werkzeug gilt:

- ein **Tooltip** erklärt, wofür es ist;
- es ist **ausgegraut**, wenn es gerade nicht anwendbar ist. Gemeint ist
  technisch nicht anwendbar, z. B. ohne geladenes Bild. Mathematisch
  unvereinbare Eingaben werden nie gesperrt, nur markiert (L8);
- seine Einstellungen (Ordnung des Drehzentrums, Farbe und Breite des Pinsels,
  …) stehen in einem **Untermenü** des Werkzeugs, nicht dauerhaft daneben.

*Betrifft u. a. 1.4, 4.3, 5.3, 6.1, 8.1.*

**L3 · Erklärungen getrennt von Bedienelementen.**
Bedienelemente stehen für sich, ohne Erklärtexte daneben. Erklärungen
(Hintergrund, Legenden, Verzerrungsangaben, Anleitungen) ruft man über ein
**Hilfe-Werkzeug** auf.
*Betrifft u. a. 6.2, 6.3, 8.3, 10.1, 10.2.*

**L4 · Fachbegriffe bleiben, wo sie genau sind.**
tiler soll eine intuitive Vorstellung von Symmetrie vermitteln, auch ihrer
Begriffe. Wo ein Fachbegriff einen Sachverhalt genau beschreibt (Spiegelachse,
Drehzentrum, Fundamentalbereich, Orbifold, Translation, Conway-Symbol), bleibt
er in der Oberfläche und wird über die Hilfe (L3) erklärt. Ersetzt werden nur
ungenaue oder rein technische Bezeichnungen.
*Betrifft 2.1–2.3.*

**L5 · Dateien und Beispiele in einer Menüleiste.**
Alles, was mit Laden, Beispielen, Speichern und Exportieren zu tun hat, steht
in einer Menüleiste und nicht verstreut über die Ansichten.
*Betrifft 4.2, 4.5.*

**L6 · Klare Rollen der Ansichten.**
Das Mosaik (L1) ist durch **Symmetriegruppe** und **Inhalt des
Fundamentalbereichs** vollständig beschrieben.

| Ansicht | Rolle | eigener Zustand | Rückgängig | Speichern / Laden |
|---|---|---|---|---|
| **Analyse** | aus einem Foto ein Mosaik bestimmen: Symmetrieelemente einzeichnen oder eine Gruppe wählen und ihre Elemente zurechtziehen; damit wird der Bildausschnitt im Fundamentalbereich zum Inhalt | Liste der eingezeichneten Symmetrieelemente und Lage ihrer Griffe im Bild | ja, eigener Verlauf | nein (nur Bilder laden) |
| **Orbifold** | das Mosaik ansehen und bemalen | – (das Mosaik) | ja, Verlauf des Mosaiks | ja, das Mosaik |
| **Generierung** | das Mosaik ausgeben | nur Exporteinstellungen | – | – |

- **Gruppe:** Anzeige und Wahl gehören zur Mosaik-Anzeige (L1). Wählt man in
  der Analyse eine Gruppe, werden alle nötigen Symmetrieelemente ins Bild
  gesetzt und müssen nur noch an die richtige Stelle gezogen werden.
- **Bilder:** Sie werden nur in die Analyse geladen.

- **Rückgängig:** Umkehrbar sein müssen genau die Operationen, die Gruppe oder
  Inhalt des Mosaiks verändern. Dafür gibt es einen gemeinsamen Verlauf.
- **Analyse:** Sie behält ihr eigenes Rückgängig für die eingezeichneten
  Elemente. Ihr Zustand wird aber weder importiert noch exportiert.
- **Generierung:** Sie hat außer den Exporteinstellungen keine Freiheitsgrade.

*Betrifft 3.1–3.4, 4.1, 4.2; beantwortet O1.*

**L7 · Einfaches Ziehen navigiert, Werkzeuge zeigen ihren Modus.**

- **Ziehen ohne Werkzeug:** Eine einfache Zugbewegung verschiebt Ebenen und
  dreht Körper, mit der Trackball-Steuerung.
- **Werkzeuge mit eigener Mauseingabe** (Pinsel, Spiegelachse zeichnen, …):
  Sie färben sich in der Werkzeugliste ein, solange sie aktiv sind.
- **Ein- und ausschalten:** per Klick (bleibt aktiv) oder durch Gedrückthalten
  der Taste (aktiv, solange gehalten).

*Betrifft 4.3, 6.1.*

**L8 · Drei Ebenen der Analyse: Bild, Skizze, Mosaik.**
Vorbild ist das Skizzenwerkzeug von Fusion 360: Elemente tragen ihre
Beziehungen sichtbar mit sich, und man sieht, ob sie noch frei oder schon
bestimmt sind.

| Ebene | zeigt | Beispiel |
|---|---|---|
| **Bild** | die Lage der Symmetrieelemente im Foto | Spiegelachse entlang einer Fliesenkante |
| **Skizze** | die Symmetrieelemente symbolisch und ihre Beziehungen | ein Drehzentrum liegt auf einer Spiegelachse; zwei Spiegelachsen bilden 45°; eine Gleitachse liegt parallel in der Mitte zwischen zwei Spiegeln |
| **Mosaik** | Symmetriegruppe und Orbifold (L1) | \*442, Spiegeldreieck mit Ecken \*4, \*4, \*2 |

- **Freiheitsgrade:** Die Skizze zeigt für jedes Element, ob seine Lage noch
  Freiheitsgrade hat oder durch Beziehungen festgelegt ist. Wie bei Fusion 360
  unterscheidet die Farbe drei Fälle: frei, bestimmt, widersprüchlich.
- **Nichts wird gesperrt:** Elemente lassen sich beliebig einzeichnen.
  Unvereinbare Elemente oder Lagen werden markiert und erklärt, aber nicht
  verhindert.
- **Skizzensymbole im Bild:** Die Beziehungen stehen als Symbole direkt an den
  Elementen im Bild, wie in Fusion 360.
- **Eigene und abgeleitete Elemente:** Leitet tiler aus einer erkannten Gruppe
  weitere Symmetrieelemente ab, sind diese farblich von den
  benutzerdefinierten abgehoben. So bleibt klar, welche Elemente man
  bearbeiten kann und welche sich aus anderen ergeben und keine Freiheitsgrade
  haben.
- **Übergang ins Mosaik:**
  - Die Mosaik-Anzeige ist immer vorhanden. Solange keine Gruppe identifiziert
    ist, ist sie leer.
  - Nach jeder Operation, aus der sich ein Orbifold im Bild ableiten lässt,
    übernimmt das Mosaik Gruppe und Bildausschnitt automatisch.
  - Das ist eine Mosaik-Operation und lässt sich mit Rückgängig umkehren (L6).
  - *Folge:* Wer das Mosaik bemalt hat und danach in der Analyse ein Element
    verschiebt, ersetzt die Malerei durch den neuen Bildausschnitt. Ein
    Rückgängig holt sie zurück.

*Betrifft 5.1, 5.4–5.6; beantwortet O3, O4.*

**L9 · Anordnung getrennt von Funktion.**
Die Bedienelemente werden als eigenständige Bausteine gebaut: Menüleiste,
Ansichtswahl, Werkzeugliste mit Untermenüs, Arbeitsfläche, Mosaik-Anzeige,
Hilfe. Ihr Verhalten ergibt sich aus ihrer Funktion. Wo sie im Fenster stehen,
legt eine eigene, leicht änderbare Layout-Schicht fest (z. B. benannte Bereiche
eines CSS-Grids). Die Anordnung wollen wir später iterieren, ohne die Bausteine
anzufassen.
*Betrifft 8.1, 8.2.*

## Rundgang als neuer Nutzer

Grundlage für die Beobachtungen unten: frischer Start ohne gespeicherte Daten,
1280 × 800 und 900 × 640 Pixel.

| Erster Start | Nach dem ersten Drehzentrum | Kleines Fenster |
|---|---|---|
| ![Erster Start](img/01-erster-start.jpg) | ![Ein Drehzentrum](img/03-ein-drehzentrum.jpg) | ![Kleines Fenster](img/06-kleines-fenster.jpg) |

---

## 1 · Sichtbarkeit des Systemzustands

*Die App zeigt immer, was gerade passiert, mit rascher Rückmeldung.*

**Beobachtungen Claude**

- **1.1 (3)** In der Analyse sieht man nicht, wie weit man ist. Dass erst ein
  **Startpunkt p** Aufbau, Prüfung und den Übergang in den Orbifold freischaltet,
  steht nur in grauen Hinweisen in der Seitenleiste. Es fehlt eine sichtbare
  Abfolge wie »1. Bild – 2. Symmetrie einzeichnen – 3. Startpunkt –
  4. prüfen«.
- **1.2 (2)** Der Pfeil »Analyse → Orbifold« ist ausgegraut, ohne zu sagen,
  was noch fehlt. Der Tooltip beschreibt nur, was der Pfeil tut.
- **1.3 (2)** Rechenzeit wird nicht angezeigt. Die Prüfung am Bild und das
  erste Öffnen der 3D-Ansicht (lädt three.js) dauern spürbar. In der
  3D-Ansicht steht dann kurz »wird geladen …«, in der Prüfung gar nichts.
- **1.4 (1)** Das aktive Werkzeug ist nur am dunklen Knopf erkennbar. Der
  Mauszeiger ist bei allen Zeichenwerkzeugen derselbe Kreuzcursor.

**Beobachtungen Linus**

- **1.5 (3)** Muster werden geladen und zwischen den Ansichten weitergereicht,
  ohne dass es einen einheitlichen Speicherzustand gibt. Der Nutzer sieht
  nicht, woran er gerade arbeitet: welche Gruppe, welcher Inhalt, und ob
  beides schon feststeht.
- **1.6 (3)** Der Arbeitsstand lässt sich weder speichern noch laden.
- Zustimmung zu 1.1–1.4.

**Entscheidung**

- Leitlinie **L1** (Zustand »Mosaik«): ein festes Element in jeder Ansicht,
  das Gruppe und Orbifold-Inhalt anzeigt, auch »noch offen« bzw. »leer«;
  Speichern und Laden als Datei. Löst 1.1, 1.5, 1.6.
- Leitlinie **L2** (Werkzeugliste mit Zustand »ausgegraut«): löst 1.2 und 1.4.
  Ein ausgegrautes Werkzeug sagt im Tooltip, was noch fehlt.
- 1.3: Für längere Berechnungen eine Fortschrittsanzeige. Zurückgestellt
  bis nach L1–L3.

---

## 2 · Übereinstimmung mit der realen Welt

*Die App spricht die Sprache der Nutzer, nicht die der Entwickler.*

**Beobachtungen Claude**

- **2.1 (3)** Viele Fachbegriffe in der Oberfläche: »Erzeuger«, »Aufbau«,
  »Inventur«, »Wortlänge«, »Voronoi-Bereich«, »Fundamentalbereich«,
  »Translationen«, »Kegelspitze«, »Preisprobe«, »Flächenprobe«. Für »Die
  Neugierige« sind die Abschnittstitel kaum zu deuten.
- **2.2 (3)** Die erste Warnung nach dem ersten Drehzentrum lautet »Keine zwei
  unabhängigen Translationen – … der Fundamentalbereich ist unbeschränkt«. Sie
  ist korrekt, aber unverständlich, und klingt nach einem Fehler, obwohl man
  einfach noch nicht fertig ist (siehe Screenshot Mitte).
- **2.3 (2)** Die Abkürzung »p« für den Startpunkt erscheint überall (»p
  setzen«, »p wählt die Kopie«), ohne dass erklärt wird, was er bewirkt.
- **2.4 (1)** Die Tastenkürzel folgen keiner Logik, die man erraten könnte:
  T = Gitter, D = Drehzentrum, S = Spiegelachse, G = Gleitachse, P =
  Startpunkt. V = Auswahl ist eine Konvention aus Grafikprogrammen.

**Beobachtungen Linus**

- Fachbegriffe, die einen Sachverhalt genau beschreiben, sollen bleiben. Das
  entspricht dem didaktischen Ziel, eine intuitive Vorstellung von Symmetrie zu
  vermitteln.
- Im Analysemodus sind die Konsequenzen der Eingaben schwer zu erfassen. Die
  Vorschläge dazu stehen bei den passenden Heuristiken: 5.4 Beratung beim
  Einzeichnen, 5.5 Platzierungshilfe, 4.5 Menüleiste, 4.6 nur ein
  Fundamentalbereich.

**Entscheidung**

- Leitlinie **L4**: 2.1 wird nicht durch Umbenennen gelöst, sondern durch
  Erklärung in der Hilfe (L3). Durchsehen, welche Begriffe nur technisch oder
  ungenau sind (z. B. »Aufbau«, »Erzeuger« für eingezeichnete Elemente), und
  nur diese ersetzen.
- 2.2: Unvollständige Eingaben sind kein Fehler. Sie werden als Zustand
  angezeigt (»noch unvollständig: es fehlt eine zweite Translationsrichtung«),
  nicht als rote Warnung. Siehe auch 9.2.
- 2.3: entfällt weitgehend mit 4.6, weil der Startpunkt p seine Rolle
  verliert.
- 2.4: vorerst lassen; die Kürzel stehen in den Tooltips der Werkzeugliste
  (L2).

---

## 3 · Benutzerkontrolle und Freiheit

*Fehler lassen sich leicht verlassen und rückgängig machen.*

**Beobachtungen Claude**

- **3.1 (3)** Im Orbifold-Modus löscht ein Gruppenwechsel im Dropdown oder eine
  Übergabe die ganze Malerei, ohne Rückfrage und ohne Rückgängig. Auch »Alles
  löschen« lässt sich nicht rückgängig machen.
- **3.2 (3)** Arbeit geht beim Neuladen verloren:
  - Das geladene Bild und die Malerei werden nicht gespeichert, die
    eingezeichneten Elemente schon. Nach dem Neuladen stehen Spiegel ohne Bild
    da.
  - Es gibt kein »Projekt speichern / öffnen«.
- **3.3 (2)** Die Übergabepfeile überschreiben den Zielmodus ohne Rückfrage.
  Ein Motiv in der Generierung ist nach »Orbifold → Generierung« ersetzt.
- **3.4 (1)** ⌘Z wirkt je nach Modus auf Unterschiedliches: Elemente in der
  Analyse, Striche im Orbifold, gar nichts in der Generierung.

**Beobachtungen Linus**

- Der Zustand ist durch den Inhalt des Fundamentalbereichs und die
  Symmetriegruppe voll beschrieben. Umkehrbar sein müssen nur Operationen, die
  diese verändern.
- Im Analysemodus bestimmen die Liste der eingezeichneten Symmetrieelemente und
  die Lage ihrer Griffe im Bild den Zustand. Rückgängig soll dort weiter
  funktionieren, aber ohne Import und Export dieses Zustands.
- Die Generierungsansicht soll außer den Einstellungen für den Export keine
  Freiheitsgrade haben.

**Entscheidung**

- Leitlinie **L6** (Rollen der Ansichten):
  - ein gemeinsamer Verlauf für das Mosaik (Gruppe und Inhalt);
  - die Analyse mit eigenem Verlauf und ohne Speichern;
  - die Generierung als reine Ausgabe.
- **3.1** gelöst durch den Verlauf: Gruppenwechsel, Übergabe und »Alles
  löschen« sind Mosaik-Operationen und damit umkehrbar.
- **3.2** gelöst durch L1 (Mosaik speichern und laden).
- **3.3** entfällt: Alle Ansichten zeigen dasselbe Mosaik, es wird nichts mehr
  weitergereicht.
- **3.4** gelöst: ⌘Z wirkt in Orbifold und Generierung auf das Mosaik, in der
  Analyse auf die Elemente.
- **Rückfrage:** nur bei echtem Verlust, d. h. wenn man ein neues Mosaik
  beginnt oder ein anderes lädt und das aktuelle nicht gespeichert ist.

---

## 4 · Konsistenz und Standards

*Gleiches sieht gleich aus und funktioniert gleich.*

**Beobachtungen Claude**

- **4.1 (2)** Die Gruppenwahl sitzt an drei verschiedenen Stellen mit drei
  Formen:
  - Analyse: entsteht aus den eingezeichneten Elementen;
  - Orbifold: Dropdown oben in der Seitenleiste;
  - Generierung: Dropdown in der Seitenleiste, aber anders beschriftet
    (»Gruppe« statt »Symmetriegruppe«).
- **4.2 (2)** »Bild laden« bedeutet in der Analyse »Foto zum Untersuchen«, in
  der Generierung »Motiv«. Im Orbifold-Modus fehlt der Knopf. »Beispiel« lädt
  je nach Modus etwas anderes.
- **4.3 (2)** Die Maus verhält sich je Modus anders:
  - Verschieben der Ansicht: Analyse Leerfläche ziehen, Generierung Leertaste
    oder rechte Maustaste, Orbifold rechte Maustaste.
  - Linksziehen: Analyse zeichnen/auswählen, Generierung Motiv verschieben,
    Orbifold drehen.
- **4.4 (1)** Die Schalter »Voronoi-Bereich von p | Orbifold« (Analyse,
  Generierung) und »Orbifold | Torus (Gitter)« (Orbifold-Modus) verwenden
  »Orbifold« für zwei verschiedene Dinge.

**Beobachtungen Linus**

- **4.5 (2)** *(aus der Diskussion zu 2)* Laden von Dateien und Beispielen und
  Sichern gehören in eine Menüleiste. → Leitlinie **L5**.
- **4.6 (3)** *(aus der Diskussion zu 2)* Es gibt zwei Konstruktionen des
  Fundamentalbereichs: die Voronoi-Zelle eines Startpunkts und den
  standardisierten Bereich (Orbifold). Diese Doppelspurigkeit ist verwirrend.
  Der standardisierte Bereich ist vorzuziehen.
- Zustimmung zu 4.1–4.4 mit den Vorschlägen unten. Zu 4.3: Eine einfache
  Zugbewegung soll navigieren (Ebenen verschieben, Körper drehen); aktive
  Werkzeuge färben sich ein.

**Entscheidung**

- **4.1:** Anzeige und Wahl der Gruppe gehören zur Mosaik-Anzeige (L1).
- **4.2:** Bilder werden nur in die Analyse geladen. Die Menüleiste (L5)
  unterscheidet »Foto öffnen …«, »Beispiele ▸«, »Mosaik öffnen / speichern«,
  »Exportieren …«.
- **4.3:** Leitlinie **L7**.
- **4.4:** Der Torus entfällt als eigene Ansicht. Es bleibt der Orbifold als
  Körper; er macht Periodizität und Kontinuität des Musters erfassbar. (Bei
  der Gruppe o ist der Orbifold selbst ein Torus.)
- **4.5:** Leitlinie **L5**.
- **4.6:** Nur noch der standardisierte Fundamentalbereich (Orbifold). Der
  Voronoi-Bereich und der Startpunkt p entfallen (O2). Hervorgehoben wird
  automatisch eine Kopie nahe der Bildmitte.

---

## 5 · Fehlervermeidung

*Besser als gute Fehlermeldungen: Fehler gar nicht erst ermöglichen.*

**Beobachtungen Claude**

- **5.1 (2)** Man kann Elemente einzeichnen, die nicht zusammenpassen. Die
  Warnung kommt danach. Das Einrasten (Gitterpunkte, 15°-Richtungen) verhindert
  schon viel. Ein Hinweis beim Zeichnen, welche Ordnungen am Gitter überhaupt
  möglich sind, fehlt.
- **5.2 (2)** Der Startpunkt p lässt sich auf einen Spiegel oder ein
  Drehzentrum setzen. Dann verschwindet die Inventur, und erst eine Warnung
  erklärt warum. Besser: beim Setzen von Spiegeln und Zentren wegrasten.
- **5.3 (1)** Die Ordnungsknöpfe 2/3/4/6 stehen immer in der Werkzeugleiste,
  auch wenn das Drehzentrum-Werkzeug nicht aktiv ist. Dort ändern sie dann das
  ausgewählte Zentrum, was man leicht unabsichtlich tut.

**Beobachtungen Linus**

- **5.4 (3)** *(aus der Diskussion zu 2)* **Beratung beim Einzeichnen.** Jedes
  korrekt eingezeichnete Element verringert die möglichen Symmetriegruppen. Das
  soll sichtbar werden:
  - Symmetrieelemente, die mit den bereits eingezeichneten unvereinbar sind,
    werden gekennzeichnet, z. B. ausgegraute Ordnungen oder Werkzeuge.
  - Sind besondere Beziehungen zwischen den Elementen nötig, wird das
    ausdrücklich gesagt.
  - Ist die Lage der eingezeichneten Elemente mit jeder Symmetriegruppe
    unvereinbar, wird das ausdrücklich gemacht.
- **5.5 (3)** *(aus der Diskussion zu 2)* **Platzierungshilfe.** Beim
  Positionieren eines Symmetrieelements zeigt die Oberfläche, was es bewirkt.
  Um eine Spiegelachse herum erscheint die gespiegelte Fortsetzung des Bildes
  beider Seiten in einer Komplementärfarbe. Der Nutzer verschiebt das Element,
  bis die Fortsetzung sich nahtlos in die Umgebung fügt.
- **5.4 präzisiert:** Die Oberfläche soll erlauben, Symmetrieelemente beliebig
  einzuzeichnen. Unvereinbare Elemente zu markieren ist gut, sie zu sperren
  nicht.
- **5.6 (3)** Es gibt drei Ebenen, deren Beziehungen dargestellt werden müssen:
  - die Lage der Symmetrieelemente im Bild;
  - eine symbolische Darstellung der Elemente und ihrer Beziehungen (Punkte
    liegen auf Linien, Linien bilden Winkel), mit Angabe, ob ein Element
    Freiheitsgrade hat oder durch Beziehungen bestimmt ist;
  - Symmetriegruppe und Orbifold in der Mosaik-Anzeige. Sie werden bei
    vollständiger und korrekter Identifikation aus der Analyse übernommen.

  Inspiriert vom Skizzenwerkzeug in Fusion 360.

**Entscheidung**

- **5.1, 5.4, 5.6:** Leitlinie **L8**. Die Mosaik-Anzeige nennt zusätzlich die
  noch möglichen Gruppen (»noch möglich: 442, \*442, 4\*2«). Nötige Beziehungen
  und unvereinbare Lagen erscheinen in der Skizze am betroffenen Element.
- **5.2:** entfällt mit dem Startpunkt p.
- **5.3:** gelöst durch L2: Die Ordnungen stehen im Untermenü des
  Drehzentrum-Werkzeugs.
- **5.5:** Während des Ziehens wird das Bild um das Element so abgebildet, wie
  das Element es behauptet (gespiegelt, gedreht, gleitgespiegelt), und als
  »Differenz« darübergelegt. Wo es passt, wird die Umgebung neutral dunkel, wo
  nicht, leuchtet sie farbig. **Kein** automatisches Einrasten an der besten
  Stelle; der Nutzer entscheidet.

---

## 6 · Wiedererkennen statt Erinnern

*Optionen sind sichtbar; man muss sich nichts merken.*

**Beobachtungen Claude**

- **6.1 (3)** Wichtige Funktionen sind versteckt:
  - **Malen:** Shift + Ziehen steht nur im Fließtext der Seitenleiste und in
    der Statuszeile.
  - **Verschieben der Ansicht:** in der Generierung nur mit Leertaste oder
    rechter Maustaste.
- **6.2 (2)** Die Statuszeile ist lang und wechselt je Werkzeug. Man liest sie
  erfahrungsgemäß kaum (siehe Screenshots).
- **6.3 (2)** Die Seitenleiste zeigt erklärende Absätze dauerhaft. Wichtige
  Bedienelemente rutschen dadurch nach unten, z. B. Malen im Orbifold-Modus oder
  die Prüfung am Bild in der Analyse.
- **6.4 (2)** *(Vorschlag)* Die Mosaik-Anzeige nennt nur Symbol und Namen der
  Gruppe. Man sieht nicht, *woran* man arbeitet.
- **6.5 (2)** *(Vorschlag)* Beispiele und gespeicherte Mosaike erkennt man nur
  am Namen.

**Beobachtungen Linus**

- Zustimmung zu 6.1–6.5.
- Die Mosaik-Anzeige zeigt immer den Inhalt des (flachen) Orbifolds.

**Entscheidung**

- **6.1:** gelöst durch L2 und L7. Der Pinsel ist ein Werkzeug in der Liste,
  Verschieben ist einfaches Ziehen.
- **6.2, 6.3:** gelöst durch L3. Die Statuszeile zeigt höchstens einen kurzen
  Hinweis zum aktiven Werkzeug, Erklärungen stehen in der Hilfe.
- **6.4:** Die Mosaik-Anzeige (L1) zeigt neben Symbol und Namen immer den
  Inhalt des flachen Orbifolds als kleines Bild, oder leer.
- **6.5:** Im Menü (L5) erscheinen Beispiele und zuletzt gespeicherte Mosaike
  mit Vorschaubild.

---

## 7 · Flexibilität und Effizienz

*Abkürzungen für Geübte, ohne Einsteiger zu überfordern.*

**Beobachtungen Claude**

- **7.1 (0)** Tastenkürzel für Werkzeuge, Ordnungen und Rückgängig sind da.
  Gut für Geübte.
- **7.2 (2)** Auf Tablets und Touchscreens fehlen Wege:
  - Malen geht nur mit Shift, Zoomen nur mit ⌘ + Scrollen.
  - Für Freunde, die den Link am Handy oder Tablet öffnen, ist das wichtig.
- **7.3 (2)** Kein schneller Einstieg über Beispiele: Es gibt je Modus genau
  ein Beispielbild. Eine kleine Galerie (Foto einer Fliese, fertiger Orbifold,
  …) würde den Einstieg stark verkürzen.
- **7.4 (0)** *(Vorschlag)* Beim Einzeichnen mehrerer gleichartiger Elemente
  bleibt das Werkzeug aktiv, bis man es abschaltet. So soll es bleiben.

**Beobachtungen Linus**

- Einverstanden mit 7.1–7.4.

**Entscheidung**

- **7.1:** Tastenkürzel bleiben, stehen in den Tooltips (L2) und wirken auch
  als Haltetaste (L7).
- **7.2:** Mit L7 lassen sich Werkzeuge antippen, und Ziehen navigiert. Dazu in
  allen Ansichten: Pinch zum Zoomen und Ziehen mit zwei Fingern zum
  Verschieben, auch bei aktivem Werkzeug. Vor den Tests auf einem Tablet
  ausprobieren.
- **7.3:** geht in 6.5 auf (Beispiele mit Vorschaubild im Menü).
- **7.4:** Werkzeuge bleiben aktiv, bis man sie abschaltet.

---

## 8 · Ästhetik und minimalistisches Design

*Nur zeigen, was gerade gebraucht wird.*

**Beobachtungen Claude**

- **8.1 (3)** Die Analyse zeigt beim ersten Start alles auf einmal:
  - 6 Werkzeuge, 4 Ordnungsknöpfe, 3 Dateiknöpfe;
  - 4 leere Abschnitte in der Seitenleiste.

  Nichts davon ist nutzbar, bevor ein Bild geladen ist (Screenshot links).
- **8.2 (2)** Im kleinen Fenster bricht die Werkzeugleiste in drei Zeilen um, und
  das Bild wird abgeschnitten (Screenshot rechts).
- **8.3 (2)** Lange Erklärtexte in allen Seitenleisten, besonders im
  Orbifold-Modus: Körperbeschreibung, Verzerrungsangaben, Legende, Malhinweis.
  Das meiste davon ist Hintergrundwissen, keine Bedienung.
- **8.4 (1)** Die Generierung zeigt ohne Motiv bunte Dreiecke. Hübsch, aber ohne
  Erklärung, was die Farben bedeuten.

**Beobachtungen Linus**

- Die vorgeschlagene Aufteilung passt als Ausgangspunkt. Die Anordnung der
  Elemente soll aber so weit wie möglich von ihrer Funktion getrennt sein: Ihr
  Verhalten entspricht ihrer Funktion, die Anordnung iterieren wir später.

**Entscheidung**

- Leitlinie **L9** (Anordnung getrennt von Funktion).
- **Erste Anordnung**, angelehnt an Fusion 360 und Figma:

  ```
  ┌───────────────────────────────────────────────────────────────┐
  │ Datei  Beispiele  Hilfe     [ Analyse | Orbifold | Generierung ] │
  ├────┬─────────────────────────────────────────┬────────────────┤
  │ ✋ │                                         │ MOSAIK         │
  │ ⟋  │                                         │ ┌────────────┐ │
  │ ◆  │        Bild / Skizze / Körper           │ │  Orbifold  │ │
  │ ⫽  │                                         │ │  (flach)   │ │
  │ #  │                                         │ └────────────┘ │
  │ ── │                                         │ *442 (p4m)   ▾ │
  │ ?  │                                         │ noch möglich: …│
  ├────┴─────────────────────────────────────────┴────────────────┤
  │ Spiegelachse – entlang einer Spiegellinie ziehen               │
  └───────────────────────────────────────────────────────────────┘
  ```

  - links eine senkrechte Werkzeugliste (L2), unten mit dem Hilfe-Werkzeug (L3);
  - rechts die Mosaik-Anzeige (L1);
  - oben die Menüleiste (L5) mit der Ansichtswahl;
  - unten optional ein kurzer Hinweis zum aktiven Werkzeug.
- **8.1:** Im leeren Zustand zeigt die Arbeitsfläche nur zwei Einstiege
  (»Foto öffnen …«, »Beispiel wählen«); die Werkzeuge sind ausgegraut, bis ein
  Bild da ist.
- **8.2:** Die senkrechte Werkzeugliste bricht nicht um. Bei Größenänderung
  wird das Bild neu eingepasst, solange man nicht selbst gezoomt oder
  verschoben hat.
- **8.3:** gelöst durch L3.
- **8.4:** entfällt mit L6. Die Generierung zeigt nur das Mosaik, leer oder
  gefüllt.

---

## 9 · Fehler erkennen, verstehen und beheben

*Fehlermeldungen in klarer Sprache, mit Lösungsvorschlag.*

**Beobachtungen Claude**

- **9.1 (2)** Einige Meldungen sind technisch und bieten keinen nächsten
  Schritt, z. B. »Kein Bereich enthält p.«, »Die Gruppe ist nicht diskret
  (beliebig kleine Verschiebungen)«, »Gezeigt wird der Voronoi-Bereich«.
- **9.2 (2)** Die rote Warnbox wird auch für normale Zwischenzustände benutzt
  (siehe 2.2). Dadurch verlieren echte Fehler, etwa »Elemente passen nicht
  zusammen«, an Gewicht.
- **9.3 (0)** Positiv: Die Prüfung am Bild gibt ein klares Urteil (»passt gut«,
  »passt nicht«) mit Vergleichswert.

**Beobachtungen Linus**

- Einverstanden mit den Vorschlägen.

**Entscheidung**

- **Drei Arten von Rückmeldung**, klar unterschieden:

  | Art | Darstellung | Beispiel |
  |---|---|---|
  | **Zustand** | neutral, z. B. in der Mosaik-Anzeige | »noch unvollständig: es fehlt eine zweite Translationsrichtung« |
  | **Widerspruch** | rot, im Bild am Element (L8) | »Ein 3-zähliges Zentrum passt nicht zu zwei Spiegeln im 90°-Winkel« |
  | **Systemfehler** | Meldung | »Die Datei ist kein tiler-Mosaik« |

- **Nächster Schritt:** Jede Widerspruchs- und Fehlermeldung nennt einen
  nächsten Schritt.
- **Sprache:** Meldungen beschreiben zuerst, was man sieht, dann den Fachbegriff
  (L4): »Diese Elemente erzeugen beliebig kleine Verschiebungen – sie können
  nicht alle stimmen (die Gruppe ist nicht diskret)«.
- **9.1:** Meldungen zu p und zum Voronoi-Bereich entfallen (4.6); die übrigen
  werden nach diesen Regeln neu formuliert.
- **9.2:** gelöst durch die Unterscheidung Zustand / Widerspruch.

---

## 10 · Hilfe und Dokumentation

*Hilfe ist auffindbar, aufgabenbezogen und knapp.*

**Beobachtungen Claude**

- **10.1 (3)** In der App gibt es keine Hilfe und keinen Einstieg: keinen
  Hinweis auf das README, keine kurze Einführung, keinen »?«-Knopf. Die
  Anleitungen mit Bildern stehen nur auf GitHub.
- **10.2 (2)** Die Fachbegriffe werden nirgends kurz erklärt. Ein Tooltip
  oder »?« neben »Orbifold«, »Fundamentalbereich« oder »Conway-Symbol« würde
  reichen.
- **10.3 (1)** Die Tooltips der Werkzeuge nennen nur den Namen und die Taste,
  nicht wofür man das Werkzeug braucht.

**Beobachtungen Linus**

- Einverstanden mit den Vorschlägen.

**Entscheidung**

Das Hilfe-Werkzeug (L3) hat drei Teile:

1. **»Was ist das?«-Modus:** Das »?«-Werkzeug in der Werkzeugliste schaltet ihn
   ein. Ein Klick auf ein Element zeigt daneben eine kurze Erklärung (ein, zwei
   Sätze, bei Bedarf mit kleiner Skizze). Klickbar sind z. B. eine Spiegelachse
   im Bild, ein Skizzensymbol, das Conway-Symbol oder der Orbifold-Körper.
2. **Glossar:** »Hilfe → Begriffe« mit den Fachbegriffen nach L4, je ein Satz
   und eine kleine Abbildung: Symmetrieelement, Spiegelachse, Drehzentrum
   (Ordnung), Gleitachse, Translation, Gitter, Symmetriegruppe,
   Fundamentalbereich, Orbifold, Conway-Symbol, Kegelspitze, Spiegelecke. Die
   Erklärungen aus 1 verlinken dorthin.
3. **Erste Schritte:** »Hilfe → Erste Schritte« mit den Anwendungsbeispielen aus
   dem README, gekürzt auf je drei bis vier Schritte. Im leeren Zustand (8.1)
   steht ein unaufdringlicher Link dorthin.

Bewusst **keine Einführungstour**, die sich beim ersten Start über die
Oberfläche legt. Solche Touren werden meist weggeklickt und widersprechen dem
ruhigen leeren Zustand.

- **10.1:** gelöst durch 1–3.
- **10.2:** gelöst durch das Glossar und »Was ist das?«.
- **10.3:** gelöst durch L2 (Tooltips sagen, wofür ein Werkzeug ist).

---

## Offene Fragen

- **O1 · Wohin wandert, was die Generierung abgibt?** → *Entschieden (L6):*
  Gruppe und Bildausschnitt werden in der Analyse festgelegt, wahlweise über
  eine Gruppe, deren Elemente man zurechtzieht. Die Gruppe lässt sich in der
  Mosaik-Anzeige wählen. Der ursprüngliche Stand der Frage:
  - Heute legt man in der Generierung die Gruppe samt Gitterform fest
    (Zellgröße, Seitenverhältnis, Winkel) und platziert ein Bild im
    Fundamentalbereich (verschieben, skalieren, drehen).
  - Nach L6 verändert das Gruppe bzw. Inhalt des Mosaiks und gehört damit in
    den Orbifold-Modus: Gruppe und Gitterform dort wählen, ein Bild dort als
    Inhalt importieren und platzieren.
  - Zu klären: Wie platziert man ein Bild auf dem 3D-Körper, oder in einer
    flachen Ansicht des Fundamentalbereichs im Orbifold-Modus?
- **O2 · Braucht es den Startpunkt p noch?** → *Entschieden: nein.* Ohne
  Voronoi-Zelle (4.6) wählt p nur, welche Kopie des Orbifolds im Bild
  hervorgehoben wird. Das entscheidet die App selbst: die Kopie nahe der
  Bildmitte.
- **O3 · Wo steht die Skizze?** → *Entschieden (L8): im Bild an den
  Elementen.* Ursprüngliche Varianten: a) Beziehungssymbole direkt im Bild
  an den Elementen, wie in Fusion 360 (z. B. ein kleines »⊥« am Schnittpunkt,
  »45°« zwischen zwei Spiegeln). Variante b: eine eigene, schematische Ansicht
  neben dem Bild, die nur Elemente und Beziehungen zeigt. Oder beides,
  umschaltbar.
- **O4 · Wie geht die Analyse ins Mosaik über?** → *Entschieden (L8):
  automatisch nach jeder Operation, die einen Orbifold ergibt; umkehrbar
  über den Mosaik-Verlauf.* Ursprüngliche Frage: Automatisch, sobald die Gruppe
  vollständig und widerspruchsfrei ist, oder auf Knopfdruck (»Ins Mosaik
  übernehmen«), sobald das möglich ist? Automatisch würde ein schon bemaltes
  Mosaik überschreiben.

- **O5 · Speicherformat: zugänglich statt JSON.** Wunsch (Linus): Die Daten
  sollen ohne Mühe zugänglich sein, am liebsten als reine PNG-Datei
  `<name>.<orbifold-symbol>.tiling`, sonst als Ordner mit PNG und JSON.
  Einwände:
  - Ein reines PNG mit Symbol im Namen legt die Gruppe nicht immer fest. Bei
    schiefen Gittern (o, 2222) fehlt der Winkel. Gruppen aus Fotos liegen
    gedreht und müssten in eine Normallage gebracht werden.
  - `*` ist in Windows-Dateinamen verboten.
  - Browser können Ordner nicht portabel herunter- oder hochladen (nur Chrome);
    übrig bliebe ein ZIP.

  *Vorschlag (Claude):* eine PNG-Datei `<name>.<symbol>.tiling.png`, `*` als
  `★` geschrieben.
  - **Bild:** eine nahtlose Kachel des Musters, für jeden Bildbetrachter.
  - **Genaue Gruppendaten:** zusätzlich als Textblock in der PNG-Datei
    (tEXt-Chunk), verlustfrei für tiler.
  - **Malerei:** ins Bild eingebrannt.
  - **Fehlt der Block** (z. B. nach Bearbeitung in einem Bildprogramm): Gruppe
    aus dem Dateinamen, Gitter aus den Bildmaßen (nicht bei schiefen Gittern).

  *Entschieden (2. Dezember 2026): PNG wie vorgeschlagen.* Umgesetzt in
  `src/pngtext.ts` (iTXt-Chunk, UTF-8) und `src/mosaicio.ts`. Die Kachel ist
  ein achsenparalleles Rechteck aus Gittervektoren, das am Gitterursprung
  beginnt; wo es keins gibt (schiefe oder gedrehte Gitter aus Fotos), wird der
  Inhaltsbereich gespeichert, dann ohne Nahtlosigkeit. Die Malerei geht beim
  Speichern ins Bild über, ist nach dem Öffnen also nicht mehr strichweise
  rückgängig zu machen. Alte `.tiler.json`-Dateien lassen sich weiter öffnen.

## Übersicht der Befunde

Alle Befunde nach dem Abgleich. **Von:** C = Claude, L = Linus.
**Phase:** siehe Maßnahmen.

| Nr. | Grad | Von | Befund | gelöst durch | Phase |
|---|---|---|---|---|---|
| 1.1 | 3 | C | Fortschritt und Abhängigkeit vom Startpunkt unsichtbar | L1, 4.6 | 1 |
| 1.2 | 2 | C | ausgegrauter Pfeil sagt nicht, was fehlt | L2 (Tooltip nennt, was fehlt) | 1 |
| 1.3 | 2 | C | keine Rückmeldung bei Rechenzeit | Fortschrittsanzeige | 6 |
| 1.4 | 1 | C | aktives Werkzeug schwer erkennbar | L2, L7 | 1 |
| 1.5 | 3 | L | kein einheitlicher Zustand beim Laden und Weiterreichen | L1, L6 | 0–1 |
| 1.6 | 3 | L | Arbeitsstand nicht speicher- und ladbar | L1 | 0 |
| 2.1 | 3 | C | Fachbegriffe | L4 + Hilfe (10) | 5 |
| 2.2 | 3 | C | erste Warnung klingt nach Fehler | Zustand statt Warnung (9) | 2 |
| 2.3 | 2 | C | »p« unerklärt | entfällt (4.6) | 1 |
| 2.4 | 1 | C | Tastenkürzel nicht erratbar | Tooltips (L2) | 1 |
| 3.1 | 3 | C | Malerei geht ohne Rückfrage verloren | Mosaik-Verlauf (L6) | 0 |
| 3.2 | 3 | C | Arbeit geht beim Neuladen verloren | L1 | 0 |
| 3.3 | 2 | C | Übergaben überschreiben ohne Rückfrage | entfällt (L1, L6) | 1 |
| 3.4 | 1 | C | ⌘Z wirkt je Modus verschieden | L6 | 0 |
| 4.1 | 2 | C | Gruppenwahl an drei Stellen | Mosaik-Anzeige (L1) | 1 |
| 4.2 | 2 | C | »Bild laden« doppeldeutig | L5, L6 (Bilder nur in die Analyse) | 1 |
| 4.3 | 2 | C | Maus je Ansicht verschieden | L7 | 1 |
| 4.4 | 1 | C | »Orbifold« für zwei Dinge | Torus-Ansicht entfällt | 1 |
| 4.5 | 2 | L | Dateien und Beispiele verstreut | L5 | 1 |
| 4.6 | 3 | L | zwei Konstruktionen des Fundamentalbereichs | nur der standardisierte; p entfällt | 1 |
| 5.1 | 2 | C | unvereinbare Elemente erst nachträglich gewarnt | L8 | 3 |
| 5.2 | 2 | C | p auf Spiegel oder Zentrum setzbar | entfällt (4.6) | 1 |
| 5.3 | 1 | C | Ordnungsknöpfe immer sichtbar | Untermenü (L2) | 1 |
| 5.4 | 3 | L | Konsequenzen der Eingaben nicht sichtbar | L8, »noch möglich« | 2–3 |
| 5.5 | 3 | L | Platzierung schwierig | Differenz-Überlagerung beim Ziehen | 4 |
| 5.6 | 3 | L | Bild, Beziehungen und Mosaik nicht verbunden | L8 | 2–3 |
| 6.1 | 3 | C | versteckte Funktionen (Shift, Leertaste) | L2, L7 | 1 |
| 6.2 | 2 | C | lange Statuszeile | L3 | 1 |
| 6.3 | 2 | C | Erklärtexte verdrängen Bedienelemente | L3 | 1 |
| 6.4 | 2 | C | Mosaik-Anzeige ohne Inhalt | Vorschaubild des flachen Orbifolds | 1 |
| 6.5 | 2 | C | Beispiele nur am Namen erkennbar | Vorschaubilder im Menü | 5 |
| 7.1 | 0 | C | Tastenkürzel vorhanden (gut) | bleibt, auch als Haltetaste | 1 |
| 7.2 | 2 | C | Tablets und Touch | L7 + Pinch und Zwei-Finger-Ziehen | 6 |
| 7.3 | 2 | C | kein schneller Einstieg über Beispiele | 6.5 | 5 |
| 7.4 | 0 | C | Werkzeug bleibt aktiv (gut) | bleibt | 1 |
| 8.1 | 3 | C | überladener erster Start | L2, L5, leerer Zustand | 1 |
| 8.2 | 2 | C | kleines Fenster: Umbruch, abgeschnitten | senkrechte Werkzeugliste, Neu-Einpassen | 1, 6 |
| 8.3 | 2 | C | lange Erklärtexte | L3 | 1 |
| 8.4 | 1 | C | bunte Dreiecke ohne Erklärung | entfällt (L6) | 1 |
| 9.1 | 2 | C | technische Meldungen ohne nächsten Schritt | Meldungsregeln (9) | 2, 6 |
| 9.2 | 2 | C | rote Box auch für Zwischenzustände | Zustand / Widerspruch / Fehler | 2 |
| 9.3 | 0 | C | klares Urteil der Prüfung (gut) | bleibt | – |
| 10.1 | 3 | C | keine Hilfe in der App | Hilfe-Werkzeug (10) | 5 |
| 10.2 | 2 | C | Fachbegriffe nirgends erklärt | Glossar, »Was ist das?« | 5 |
| 10.3 | 1 | C | Tooltips nur mit Namen | L2 | 1 |

## Maßnahmen: Reihenfolge der Umsetzung

Die Phasen sind nach Abhängigkeiten geordnet. Jede endet mit einem
lauffähigen, veröffentlichten Stand.

**Phase 0 · Grundlage: das Mosaik als Zustand** *(kaum sichtbar, trägt alles
Weitere)*
- **Datenmodell Mosaik (L1):** Symmetriegruppe und Inhalt des
  Fundamentalbereichs.
- **Mosaik-Verlauf (L6):** Rückgängig und Wiederholen für alle Operationen, die
  das Mosaik verändern.
- **Speichern und Laden** als Datei, mit eingebettetem Bildausschnitt und
  Malerei.
- **Analyse-Verlauf getrennt** davon, ohne Speichern.

*Löst 1.5, 1.6, 3.1, 3.2, 3.4.*

> **Stand: umgesetzt (1. Dezember 2026).**
> - **Datenmodell und Verlauf:** `src/mosaic.ts`, unveränderliche Zustände mit
>   History, Dateiformat `.tiler.json` mit eingebettetem PNG. Dazu
>   `src/mosaicio.ts` (Datei, automatisches Sichern im Browser) und
>   `src/orbsource.ts` (Mosaik → 3D-Ansicht).
> - **Orbifold-Modus:** arbeitet auf dem Mosaik. Malen, Gruppenwahl und
>   Übergaben sind Mosaik-Operationen. ⌘Z / ⇧⌘Z wirken im Orbifold-Modus und
>   in der Generierung auf das Mosaik, in der Analyse weiter auf die
>   eingezeichneten Elemente.
> - **Speichern und Öffnen:** vorläufig über Knöpfe in der Orbifold-Seitenleiste;
>   das Menü kommt in Phase 1.
> - **Noch nicht in Phase 0:** Die Generierung hat weiter ihren eigenen Zustand
>   (Phase 1). Es gibt noch keine Rückfrage bei ungespeicherten Änderungen; sie
>   braucht das Menü aus Phase 1.

**Phase 1 · Neue Oberfläche aus Bausteinen** *(L2, L5, L7, L9)*
- **Layout-Schicht (L9)** mit den Bausteinen Menüleiste, Ansichtswahl,
  Werkzeugliste, Arbeitsfläche, Mosaik-Anzeige.
- **Menüleiste (L5):** Foto öffnen, Beispiele, Mosaik öffnen und speichern,
  Exportieren, Hilfe.
- **Werkzeugliste (L2, L7):** mit Tooltips, Ausgrauen (mit Begründung) und
  Untermenüs. Aktive Werkzeuge sind eingefärbt, einschaltbar per Klick oder
  Haltetaste. Einfaches Ziehen navigiert.
- **Mosaik-Anzeige (L1, 6.4):** Vorschaubild des flachen Orbifolds, Gruppe
  anzeigen und wählen, leer, solange nichts feststeht.
- **Was wegfällt:** Voronoi-Bereich, Startpunkt p, Torus-Ansicht,
  Übergabepfeile, Erklärtexte in den Seitenleisten.
- **Generierung als reine Ausgabe (L6)** mit Exporteinstellungen.
- **Leerer Zustand** mit zwei Einstiegen (8.1).

*Löst die meisten Befunde mit Grad 1–2 und 1.1, 4.6, 6.1, 8.1.*

> **Stand: umgesetzt (2. Dezember 2026).**
> - **Bausteine:** `src/layout.css` (Bereiche per CSS-Grid), `src/menu.ts`
>   (Menüleiste), `src/toollist.ts` (Werkzeuglisten mit Tooltip, Begründung
>   beim Ausgrauen, Untermenü, Tippen/Halten). Die Mosaik-Anzeige steht in
>   allen Ansichten rechts oben.
> - **Analyse:** kein Startpunkt und kein Voronoi-Bereich mehr; der Orbifold
>   wird in der Kopie nahe der Bildmitte gezeigt. Jede Operation, die einen
>   Orbifold ergibt, übernimmt Gruppe und Bildausschnitt ins Mosaik
>   (rückgängig über den Mosaik-Verlauf). Ohne Foto zeigt die Arbeitsfläche
>   nur »Foto öffnen …« und »Beispiel laden«.
> - **Orbifold:** keine Torus-Ansicht mehr (bei o ist der Orbifold der Torus);
>   statt der Körperbeschreibung eine Zeile »Körper · Verzerrung«. Der Pinsel
>   ist ein Werkzeug (B), Shift bleibt als Haltetaste.
> - **Generierung:** zeigt das Mosaik, einstellbar sind nur Ausschnitt,
>   Auflösung und ob der Fundamentalbereich eingeblendet ist. Übergabepfeile
>   entfallen.
> - **Weggefallen, bewusst:** das Motiv-Beispiel und der SVG-Export (er hing am
>   SVG-Motiv der alten Generierung). Ein Motiv kommt künftig über die Analyse
>   oder die Malerei ins Mosaik.
> - **Noch offen:** Das Mosaik startet mit 442 statt leer; die Erklärtexte der
>   Analyse-Seitenleiste (Prüfung, Aufbau) warten auf die Hilfe aus Phase 5.

**Phase 2 · Analyse: Gruppe wählen und Übergang ins Mosaik** *(L6, L8)*
- **Gruppe wählen:** Die Gruppenwahl setzt alle nötigen Symmetrieelemente ins
  Bild, man zieht sie nur noch zurecht.
- **Automatische Übernahme** ins Mosaik nach jeder Operation, die einen
  Orbifold ergibt.
- **Abgeleitete Elemente** farblich von den eigenen abgehoben.
- **»Noch möglich: …«** in der Mosaik-Anzeige.
- **Rückmeldungen** nach den drei Arten aus 9.

*Löst 2.2, 5.4 (teilweise), 9.1, 9.2.*

> **Stand (2. Dezember 2026): Gruppenwahl und »noch möglich« umgesetzt.**
> Entscheidungen (Linus): die 17 Gruppen als Gitter von Icons mit dem
> Orbifold-Symbol in der Mosaik-Anzeige, Spalten nach höchster Drehordnung,
> Zeilen ohne Spiegelung / nur Gleitspiegelung / mit Spiegeln. Die erzeugte
> Gruppe ist hervorgehoben. Ein Klick setzt ihre Elemente ins Bild. Die Gruppe
> zu ermitteln bleibt beim Nutzer: keine automatische Prüfung der Kandidaten.
> - **Ausschließen** (`src/possible.ts`): nur notwendige Bedingungen, damit
>   nie eine mögliche Gruppe wegfällt. Drehordnungen müssen die höchste
>   Ordnung teilen; ein Spiegel verlangt Spiegel, eine Gleitspiegelung
>   Spiegelungen; ein n-Zentrum auf einem Spiegel verlangt eine Spiegelecke
>   mit Vielfachem von n. Ausgeschlossene Gruppen sind blass, aber anklickbar
>   (nichts wird blockiert, L8); der Tooltip nennt den Grund.
> - **Vorlagen** (`src/template.ts`): aus den Elementen der Gruppe gierig
>   gewählt, bis sie genau die Gruppe erzeugen. Ergebnis jeweils Gitter plus
>   höchstens ein Drehzentrum und ein Spiegel bzw. eine Gleitachse. Sie
>   ersetzen die eingezeichneten Elemente (rückgängig mit ⌘Z). Außerhalb der
>   Analyse beginnt ein Klick ein neues, leeres Mosaik.
> - **Abgeleitete Elemente** (Spiegel, Gleitachsen, Drehzentren der ganzen
>   Gruppe) sind grau; die Ringe der Drehzentren behalten die Farbe ihrer
>   Klasse aus der Inventur. Eigene Elemente behalten ihre Farben.
>
> **Stand (17. Dezember 2026): Phase 2 umgesetzt.** Rückmeldungen nach 9
> (`src/feedback.ts`):
> - **Zustand** in der Mosaik-Anzeige, neutral: »Noch keine Elemente
>   eingezeichnet …«, »Noch unvollständig: Es fehlt eine zweite
>   Translationsrichtung …«, jeweils mit nächstem Schritt und »Das Mosaik
>   bleibt …«. Das Vorschaubild ist dann blass.
> - **Widerspruch** rot im Bild: ein Kasten oben auf der Arbeitsfläche und eine
>   Markierung (roter Saum, »!«) an den Elementen, ohne die die übrigen
>   zusammenpassen. Gefunden, indem jedes Element probeweise weggelassen wird.
> - **Systemfehler** als Meldung unten auf der Arbeitsfläche (Datei, Bild,
>   Export), mit nächstem Schritt, bis sie geschlossen oder ersetzt wird.
> - Die roten Warnlisten in der Seitenleiste (Erzeuger, Aufbau, Inventur)
>   entfallen, ebenso die Hinweise zum Startpunkt (9.1).

**Phase 3 · Skizze: Beziehungen und Freiheitsgrade** *(L8)*
- **Beziehungssymbole** im Bild an den Elementen: Punkt auf Linie, Winkel
  zwischen Achsen, Parallelität, Abstand zum Gitter.
- **Färbung:** frei, bestimmt, widersprüchlich.
- **Widersprüche** am betroffenen Element, mit nächstem Schritt.

*Löst 5.1, 5.4, 5.6. Der anspruchsvollste Teil: Es braucht eine Analyse,
welche Beziehungen zwischen den eingezeichneten Elementen bestehen bzw. für
eine Gruppe nötig sind.*

**Phase 4 · Platzierungshilfe** *(5.5)*
- Differenz-Überlagerung des abgebildeten Bildes beim Ziehen eines Elements,
  ohne Einrasten.

**Phase 5 · Hilfe und Beispiele** *(L3, L4, 10, 6.5)*
- »Was ist das?«-Modus, Glossar, Erste Schritte.
- Beispiele und zuletzt geöffnete Mosaike mit Vorschaubild.
- Begriffe durchsehen: nur ungenaue oder technische ersetzen (L4).

**Phase 6 · Feinschliff**
- Touch: Pinch und Zwei-Finger-Ziehen (7.2).
- Fortschrittsanzeige (1.3).
- Neu-Einpassen bei Größenänderung (8.2).
- Übrige Meldungstexte (9.1).

**Danach: Tests mit 3–5 Freunden** (lautes Denken, siehe Zweck). Eine erste
kleine Runde ist schon nach Phase 2 sinnvoll: Dann stehen Mosaik, neue
Oberfläche und der vereinfachte Analyse-Einstieg, und wir erfahren früh, ob die
Grundrichtung stimmt, bevor wir in die aufwendige Skizze (Phase 3)
investieren.
