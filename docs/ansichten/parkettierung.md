[Dokumentation](../README.md) › Ansichten › Parkettierung

# Parkettierung

Der [Orbifold](../konzepte/orbifold.md) über die ganze Ebene ausgebreitet: An einer verklebten Kante geht es auf der
anderen Seite weiter, an einem Spiegel gespiegelt. Auf dieser Ebene zeichnet man **Kacheln** und **Bandlinien**, die
man im [Mosaik](mosaik.md) zusammensetzt.

![Die Ansicht Parkettierung: die Malerei unter der Gruppe 442](../bilder/malen-3-ausgebreitet.jpg)

*Die Malerei aus [Einen Orbifold bemalen](../beispiele/orbifold-bemalen.md), ausgebreitet. In der Mitte der Umriss
des Fundamentalbereichs mit seinen Drehzentren und Klebekanten.*

Die Ebene ist eine Vektorgrafik und bleibt bei jedem Zoom scharf. Ist das Motiv selbst ein SVG oder eine
Konstruktion, bleibt es das durchgehend; gerastert wird nur für den Körper in 3D und für PNG.

## Werkzeuge

| Werkzeug | Taste | was es tut |
|---|---|---|
| **Auswahl** | V | Kacheln und Bandlinien auswählen (Klick, Shift-Klick, ⌘A); ziehen verschiebt die Ansicht |
| **Kachel** | M | eine Kachel zeichnen: reihum die Ecken anklicken; zurück an der ersten ist sie fertig, die Eingabetaste schliesst sie mit einer Strecke |
| **Band** | N | eine Bandlinie zeichnen, ebenso; die Eingabetaste beendet sie offen, zurück an der ersten Ecke ist sie geschlossen |
| **Zusammensetzen** | G | aus Kacheln (oder Bandlinien) und ihren Kopien ein Stück machen |

**Wo die Ecken einrasten** – in jeder Kopie des Orbifolds: an den Ecken des Fundamentalbereichs; an den Ecken eines
Motivs, das eine Vektorgrafik ist, und an den Schnittpunkten seiner Linien und Kreise; bei einer Konstruktion als
Motiv an ihren Punkten und an allen Schnittpunkten ihrer sichtbaren Geraden und Kreise, so genau, wie die Konstruktion
sie berechnet; an den Ecken schon gezeichneter Kacheln. Alt rastet nicht ein, ⌫ nimmt die letzte Ecke zurück.

**Bögen.** Klickt man vor der nächsten Ecke auf einen Kreis des Motivs, der durch die letzte Ecke geht, wird die
nächste Kante ein Bogen darauf, auf der Seite des Klicks. Die nächste Ecke muss dann auf diesem Kreis liegen; tiler
markiert die Punkte darauf und lässt nur sie zu.

Eine Kachel darf über mehrere Kopien des Orbifolds reichen. Ob Kacheln zusammenpassen, prüft tiler hier nicht; das
zeigt sich im Mosaik.

### Zusammensetzen

Kacheln und Bandlinien werden nicht von selbst über die Ebene ausgebreitet. Oft gehören aber Kopien zusammen, etwa
die um ein Drehzentrum, auch von verschiedenen Kacheln. Das Werkzeug **Zusammensetzen** macht daraus ein Stück:

1. Eine Kachel (oder Bandlinie) anklicken, im Bild oder in der Liste rechts: Sie ist der erste Teil und ausgewählt;
   ihre Kopien unter der Symmetriegruppe erscheinen gestrichelt.
2. Ein Klick auf eine Kopie nimmt sie dazu. Ein Klick auf eine andere Kachel nimmt auch sie dazu und zeigt ihre Kopien.
   Ein Klick auf einen Teil wählt ihn aus, ⌫ nimmt den ausgewählten heraus.
3. Die Eingabetaste macht ab zwei Teilen eine zusammengesetzte Kachel `KG1` (bzw. ein Band `BG1`); Esc bricht ab.

Kacheln und Bänder bleiben getrennt: Der erste Teil entscheidet, was entsteht. Jeder Teil behält sein Aussehen.

## Seitenleiste

- **Orbifold** – der Orbifold, der ausgebreitet wird.
- **Kacheln** – je Kachel ihre Füllung, die Farbe ihres Umrisses (∅: keine) und dessen Linientyp. Sind mehrere
  ausgewählt, gilt eine Änderung für alle.
- **Bandlinien** – je Linie, ob sie offen oder geschlossen ist und wie viele Ecken sie hat. Breite, Farbe und
  Kreuzungen bekommen Bänder erst im Mosaik.

## Menüs

| Menü | Eintrag | |
|---|---|---|
| Datei | Orbifold öffnen …, speichern … | `.orbifold.svg` |
| | Kacheln öffnen …, Kacheln speichern … | `.tile.svg` ([Format](../dateiformate.md#kacheln-tilesvg)); öffnen ersetzt die Kacheln |
| | Bänder öffnen …, Bänder speichern … | `.band.svg` ([Format](../dateiformate.md#bandlinien-bandsvg)) |
| | Als PNG exportieren (1×, 2×, 4×) …, Als SVG exportieren … | den sichtbaren Ausschnitt; die Grösse in Pixeln nennt der Tooltip |
| Bearbeiten | Rückgängig, Wiederholen, Alle auswählen, Auswahl löschen | für Kacheln und Bandlinien |
| Ansicht | Einpassen | |
| | Fundamentalbereich zeigen | seinen Umriss ein- oder ausblenden, nur auf dem Bildschirm |
