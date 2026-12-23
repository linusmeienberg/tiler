[Dokumentation](README.md) › Entwicklung

# Entwicklung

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
npm run doku-bilder # Bilder und Beispieldateien der Dokumentation neu erzeugen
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

**API-Dokumentation im Browser:** `npm run dev`, dann `/api.html`. Die Seite liest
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
| `docs/` | die Dokumentation; `docs/bilder` und `docs/dateien` erzeugt `npm run doku-bilder` |
| `scripts/doku/`, `playwright.doku.config.ts` | die Bilder und Beispieldateien der Dokumentation, als Abläufe wie in den Browsertests |
| `tests/` | Tests (Vitest) |
| `tests/e2e/`, `playwright.config.ts` | Browsertests (Playwright): Kernabläufe je Ansicht; `helpers.ts` für Ansichten, Menüs, Dateien und Lagen |
| `docs/design/` | Entwurfsnotizen: Ansichten und Schnittstellen, der Orbifold als Zustand, UX-Heuristiken |
| `docs/nutzertest.md` | wie ein Agent ohne Kenntnis des Codes tiler ausprobiert, als Ersatz für Rückmeldungen von Nutzern |

## Bilder der Dokumentation

Die Bildschirmfotos in `docs/bilder` und die Beispieldateien in `docs/dateien` macht niemand von Hand. Die Skripte in
`scripts/doku/` bedienen tiler mit Playwright, wie die Browsertests: je durchgerechnetem Beispiel eines
(`vom-zirkel-zum-mosaik.spec.ts`, `symmetrie-eines-musters.spec.ts`, `orbifold-bemalen.spec.ts`), die gemeinsamen
Handgriffe in `ablauf.ts`. Sie gehen genau die Schritte, die die Seiten in `docs/beispiele` beschreiben, und halten
unterwegs fest, was die Seiten zeigen.

```bash
npm run doku-bilder   # eigener Server auf Port 5197; schreibt docs/bilder/*.jpg und docs/dateien/*
```

Nach einer Änderung an der Oberfläche: laufen lassen, die Bilder ansehen (`git diff --stat docs/bilder`), und wo sich
ein Ablauf geändert hat, Skript und Text der Seite zusammen anpassen. Scheitert ein Skript, hat sich ein Ablauf
geändert, den die Dokumentation beschreibt.

## Wie tiler rechnet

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
