# Nutzertest mit einem Agenten ohne Kenntnis des Codes

Die Browsertests (`tests/e2e/`) prüfen, ob Aktionen erreichbar sind und tun, was
sie sollen. Ob jemand, der tiler nicht kennt, sie *findet* und *versteht*, prüfen
sie nicht. Dafür bekommt von Zeit zu Zeit – etwa vor einer grösseren Version oder
nach einer neuen Ansicht – ein Agent eine Aufgabe, der tiler nur so sieht wie ein
Nutzer. Seine Rückmeldung ersetzt keine echten Nutzer, zeigt aber Stellen, an denen
man hängen bleibt.

## Regeln für den Agenten

- Er bekommt nur die Adresse der laufenden App (`npm run dev`, z. B.
  `http://localhost:5199/`) und einen Browser, den er über Playwright steuert:
  Bildschirmfotos ansehen, klicken, tippen, ziehen, Dateien laden und speichern.
- **Kein Zugriff** auf den Ordner des Projekts: nicht auf `src/`, `tests/`, die
  README oder diese Datei. Hilfe findet er nur in der App selbst (Statuszeile,
  Tooltips, Menüs, »Hilfe«).
- Er liest nicht den Seitenaufbau (DOM, Speicher des Browsers, `window.__tiler`),
  um sich zu orientieren, sondern schaut auf Bildschirmfotos, wie ein Mensch.
  Den DOM darf er nur nutzen, um ein Element, das er auf dem Bild sieht, zu treffen.
- Er arbeitet in einem eigenen Ordner im Scratchpad; Dateien, die er braucht
  (ein Foto, eine SVG), bekommt er dorthin gelegt.

## Aufgaben

Eine bis drei pro Durchgang, in Worten eines Nutzers, ohne Namen von Werkzeugen:

1. Konstruiere mit Zirkel und Lineal ein regelmässiges Sechseck und speichere es.
2. Finde heraus, welche Symmetrie das Beispiel »Testmuster« hat, und speichere den
   Orbifold.
3. Nimm die Konstruktion aus Aufgabe 1, bestimme ihre Symmetrie 632 und zeichne
   in der Parkettierung eine Kachel, die einen Kreisbogen der Konstruktion als
   Rand hat.
4. Lege aus Kacheln ein Mosaik, das sich in zwei Richtungen wiederholt, und
   exportiere ein Bild davon.
5. Zeichne zwei Bänder, die sich kreuzen, und flechte sie so, dass sie abwechselnd
   oben und unten liegen.

## Bericht

Der Agent berichtet für jede Aufgabe:

- ob er sie geschafft hat, und wie viele Versuche oder Umwege es brauchte;
- wo er nicht weiterwusste, was er erwartet hatte und was stattdessen geschah;
- Bezeichnungen, Meldungen oder Symbole, die er nicht verstand oder missverstand;
- Fehler (Meldungen, Abstürze, Ergebnisse, die nicht stimmen);
- was ihm geholfen hat.

Ausgewertet wird der Bericht von Hand: Was mehrfach auffällt oder eine Aufgabe
verhindert, wird ein Punkt für die nächste Runde.
