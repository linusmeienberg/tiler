[Dokumentation](README.md) › Bedienung

# Bedienung

Was in allen Ansichten gleich ist.

## Aufbau des Fensters

- **Oben** die Menüleiste (Datei, Bearbeiten, Ansicht, Hilfe; in der Symmetrie zusätzlich Beispiele) und die fünf
  Ansichten. Die Menüs zeigen nur, was in der aktiven Ansicht etwas tut. Ein Eintrag, der gerade nicht geht, ist
  blass; sein Tooltip sagt, was noch fehlt.
- **Links** die Werkzeuge der Ansicht, mit ihrer Taste. Unter einem aktiven Werkzeug stehen seine Optionen.
- **In der Mitte** die Zeichenfläche.
- **Rechts** die Seitenleiste: in Symmetrie, Orbifold und Parkettierung immer zuoberst der aktuelle Orbifold,
  darunter was die Ansicht braucht. Abschnitte mit ▾ lassen sich einklappen.
- **Unten** die Statuszeile. Sie sagt, was ein Klick an der Stelle unter dem Zeiger täte, und was als Nächstes
  fehlt. Wer nicht weiterweiss, liest hier.

## Werkzeuge und Tasten

| | |
|---|---|
| Taste kurz antippen | schaltet das Werkzeug ein oder wieder aus |
| Taste gedrückt halten | das Werkzeug gilt nur, solange die Taste gehalten wird |
| Esc | bricht ab, was gerade entsteht, und legt dann das Werkzeug weg |
| Scrollen | verschiebt die Ansicht |
| ⌘/Strg + Scrollen, Pinch | zoomt um den Zeiger |
| Leertaste + Ziehen | verschiebt die Ansicht, auch mitten in einem Werkzeug |
| F, »Ansicht → Einpassen« | holt alles in die Ansicht |
| ⌘Z, ⇧⌘Z | rückgängig, wiederholen – jede Ansicht hat ihren eigenen Verlauf; Orbifold und Gruppenwahl teilen sich den des Orbifolds |
| ⌘A, Entf | alles auswählen, Auswahl löschen |
| Alt (beim Zeichnen) | rastet nicht ein |

Wo es nötig ist, sind die Tasten bei der Ansicht beschrieben.

## Speichern und Öffnen

Jede Ansicht speichert über **Datei → … speichern** (⌘S) und öffnet über **Datei → … öffnen** (⌘O); Dateien kann
man auch auf die Zeichenfläche ziehen. Man wählt nur den Namen, die Endung steht fest (`.construction.svg`,
`.orbifold.svg`, `.tile.svg`, `.band.svg`, `.mosaic.svg`). In Chrome und Edge geschieht das im Speicherdialog des
Systems. Safari und Firefox lassen Webseiten diesen Dialog nicht öffnen: Dort fragt tiler selbst nach dem Namen, und
die Datei landet im Download-Ordner.

**tiler behält beim Neuladen nichts.** Ein Neuladen der Seite beginnt leer; was bleiben soll, speichert man als
Datei. **Datei → Neu** beginnt ebenfalls von vorn (in der Konstruktion nur mit dem Blatt, ⌘Z nimmt es zurück).

Es gibt keinen Server: Bilder und Zeichnungen verlassen den Rechner nicht.

## Wie die Ansichten zusammenhängen

```
Konstruktion ──(Datei → Symmetrie bestimmen)──▶ Symmetrie ──▶ Orbifold
                                                   │             │
                                                   └──▶ Parkettierung ──(Kacheln, Bänder)──▶ Mosaik
```

Symmetrie, Orbifold und Parkettierung arbeiten am selben **Orbifold**: Symmetriegruppe, Motiv und Malerei. Was man
in der einen ändert, sehen die anderen sofort. Konstruktion und Mosaik sind eigene Blätter; zu ihnen kommt man über
Dateien oder die Menüpunkte »Symmetrie bestimmen« und »Kacheln und Bänder der Parkettierung übernehmen«.
