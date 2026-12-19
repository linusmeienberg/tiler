# Plan: Der Orbifold-Patch ist der Programmzustand, das Gitter verschwindet

Stand: 18.12.2026, Branch `ohne-gitter`. Breaking changes sind erlaubt, alte Dateien und Autosaves müssen nicht mehr lesbar sein.

## Ziel

Eine Symmetriegruppe ist vollständig durch ihren Orbifold-Patch gegeben:
- das Vieleck,
- für jede Kante „Spiegel“ oder „verklebt mit Kante j durch Drehung, Verschiebung oder Gleitspiegelung“.

Die Gruppe wird von den Bewegungen erzeugt, die den Patch an seinen Kanten an sich selbst anlegen (Polygonsatz von Poincaré). Ausgebreitet wird der Patch durch Fluten über seine Kanten.

Gitter, Gitterbasis, Gitterparameter, Nebenklassenvertreter und Startpunkt p gibt es im Zustand nicht mehr. Die Verschiebungen der Gruppe werden nur dort aus dem Patch **abgeleitet**, wo sie selbst der Gegenstand sind:
- Torus-Ansicht,
- nahtlose Kachel beim Export,
- zwei 3D-Körper,
- Vergleichswert der Abweichungsprüfung.

Sie werden nie gespeichert.

Das Wissen über die 17 Gruppen steht ausdrücklich als Daten in einem Modul: Namen, Patch, Symmetrieelemente, Merkmale. Was sich aus dem Patch ableiten lässt, wird in Tests gegen diese Daten geprüft, nicht stillschweigend statt ihrer benutzt.

## Gliederung des Codes

```
src/
  geometry/       reine Mathematik, kein Wissen über Muster
    isometry.ts       Bewegungen: anwenden, verketten, Art, Zentrum, Achse
    polygon.ts        Fläche, Schwerpunkt, Clipping, Punkt-im-Vieleck, Abstände

  groups/         alles Wissen über die 17 Gruppen
    table.ts          die 17 Einträge (siehe unten)
    patch.ts          Typ Patch und was daraus folgt
    notation.ts       Conway-Symbol, Preisrechnung (heute orbifold.ts)

  analysis/       vom Foto zum Patch
    scene.ts          gezeichnete Elemente (ohne Gitter)
    fit.ts            Einpassen: Merkmale aus table.ts, Ergebnis = Patch
    deviation.ts      Abweichungsprüfung (heute overlay.ts)
    draw.ts           Elemente, Markierungen, Vorlage

  mosaic/         der Programmzustand
    mosaic.ts         { Patch, Inhalt, Striche }, Verlauf, Dateiformat
    mosaicio.ts       Speichern, Laden, Autosave
    pngtext.ts        Daten im PNG
    picture.ts        Inhalt des Patches als Bild, Kachel (heute orbsource.ts, cell.ts)

  generate/
    generate.ts       Ausbreiten im Ausschnitt, Export

  space/          3D
    orbifold3d.ts     three.js-Ansicht, Torus
    bodies.ts         die Orbifold-Körper

  ui/             DOM und Verdrahtung
    main.ts           Start, Modi, Zustand verbinden
    analysis-ui.ts    Werkzeuge, Ziehen, Vorlagen-Panel
    mosaic-ui.ts      Gruppenauswahl, Vorschau, Meldungen
    menu.ts, toollist.ts, view.ts
```

**Abhängigkeiten** laufen nur in eine Richtung: `geometry` → `groups` → `analysis`, `mosaic`, `generate`, `space` → `ui`. Alles bis einschließlich `groups` und die Logik in `analysis` und `mosaic` ist ohne DOM. Die Tests spiegeln dieselben Ordner.

**Umgesetzt mit diesen Abweichungen:**
- `view.ts` (Bildschirm ↔ Muster) ist reine Rechnung und liegt in `geometry/`.
- Die Zeichenform des Patches (`groups/domain.ts`) und seine Markierungen auf einer Canvas (`groups/marks.ts`: Farben, Drehzentrum-Symbol, `drawOrbifold`) liegen in `groups/`, weil Analyse, Generierung und Texturen sie teilen.
- `overlay.ts` heißt `analysis/deviation.ts`. `orbsource.ts` und `cell.ts` sind als `mosaic/picture.ts` und `mosaic/cell.ts` umgezogen, aber nicht zusammengelegt; die Typen der Musterquelle (`PatternSource`) gehören zu `picture.ts`, `space` liest sie von dort.
- Aus `main.ts` sind die zustandslosen Teile herausgezogen (`analysis-ui.ts`: Vorlage zeichnen und Merkmal aufnehmen; `mosaic-ui.ts`: Gruppentabelle und Mosaik-Anzeige). Zustand und Verdrahtung bleiben in `main.ts`.

## `groups/patch.ts`

```ts
type Via = "rotation" | "translation" | "glide";
type PatchEdge = { kind: "mirror" } | { kind: "glued"; partner: number; via: Via };

interface Patch {
  conway: string;          // "4*2"
  polygon: Point[];        // gegen den Uhrzeigersinn
  edges: PatchEdge[];      // Kante i: polygon[i] → polygon[i+1]
}
```

Reine Funktionen:

| Funktion | Ergebnis |
|---|---|
| `gluing(p, i)` | Die Bewegung, die den Patch über Kante i an sich selbst anlegt. Bei einer Spiegelkante die Spiegelung, bei einer verklebten Kante die Bewegung, die Kante `partner` auf Kante i legt. Sie folgt aus `via` und den Endpunkten: Drehung und Verschiebung legen Anfang auf Ende, Gleitspiegelung Anfang auf Anfang. |
| `vertexCycles(p)` | Eckenzyklen mit Winkelsumme: Ordnung der Drehzentren (2π/Summe) und Spiegelecken (π/Summe). |
| `check(p)` | Bedingungen von Poincaré: Partner gegenseitig, Gegenkanten gleich lang, Verklebungsart passt zur Bewegung, Ordnungen ganzzahlig, Ecken passen zum Conway-Symbol. |
| `copies(p, rect, max)` | Fluten von der Identität über jede Kante zum Nachbarn h ∘ gluing(i). Entdopplung über den Schwerpunkt der Kopie in einem Raster. |
| `elementsIn(p, rect)` | Drehzentren, Spiegelachsen und Gleitachsen im Ausschnitt: Bilder der Elemente, die den Patch treffen. |
| `translations(p)` | Die zwei kürzesten unabhängigen Verschiebungen der Gruppe. Abgeleitet, nur für Torus, Kachel, Körper und Vergleichswert. |
| `transformed(p, f)` | Patch unter einer affinen Abbildung (Einpassen); bleibt gegen den Uhrzeigersinn. |
| `normalized(p)` | Schwerpunkt im Ursprung. Die Liste beginnt mit der Ecke höchster Ordnung, bei Gleichstand nach Winkel um den Schwerpunkt. Ohne besondere Ecken (o, \*\*, xx, \*x) beginnt sie mit der Ecke mit kleinstem y, dann kleinstem x. |

## `groups/table.ts`

Ein Eintrag pro Gruppe, alles in den Koordinaten ihres Standard-Patches:

```ts
interface GroupEntry {
  conway: string;                 // "4*2"
  iuc: string;                    // "p4g"
  family: "affine" | "stretch" | "similarity";   // wie der Patch sich verformen darf
  patch: Patch;
  elements: {                     // die Symmetrieelemente des Patches, ausdrücklich
    centers: { vertex: number; order: 2 | 3 | 4 | 6; corner: boolean }[];
    mirrors: { edge: number }[];
    glides: { edges: [number, number]; axis: [Point, Point] }[];      // Achse, Länge = Gleitvektor
    translations: { edges: [number, number]; from: Point; to: Point }[];
  };
  traits: { maxOrder: 1 | 2 | 3 | 4 | 6; mirrors: boolean; reflections: boolean; corners: number[] };
}
```

- `elements` sind genau die Merkmale, die das Einpassen braucht. Die Buchstaben im Vorlagen-Panel folgen ihrer Reihenfolge.
- Ein Test prüft für alle 17, dass `patch`, `elements`, `traits` und `conway` zusammenpassen.
- Erzeugt wurde die Tabelle einmal aus dem bisherigen Code; das Skript ist gelöscht, die Tabelle wird von Hand gepflegt.

## Was sich in den anderen Teilen ändert

**Einpassen (`analysis/fit.ts`):**
- Die Vorlage ist der Eintrag aus `table.ts`.
- Die Länge des Gleitvektors kommt aus der Tabelle, `glideLength` mit Gittersuche entfällt.
- Ergebnis ist `transformed(patch, T)`. `Template.realization`, `t1`, `t2` und `lattice` entfallen, die Verformungsfamilie kommt aus `family`.

**Mosaik (`mosaic/`):**
- Der Zustand ist `{ label, origin, patch }`, der Patch ist normalisiert.
- `realization`, `base`, `reference`, `domain`, `table` und `movedGroup` entfallen.
- Der Inhalt deckt nur den Patch ab (Umrisskasten plus Rand).
- Neues Dateiformat. Ältere Dateien werden mit Meldung abgelehnt, ein alter Autosave verworfen.
- `rectangularPeriod` rechnet mit `translations(patch)`.

**Analyse:**
- `analysis()` mit Konstruktion, Hilfspunkten und Inventur entfällt. Der eingepasste Patch ist alles.
- Die Abweichungsprüfung nimmt `copies(patch, Bildrechteck)`.
- Das Szenenelement `lattice` wird ganz gestrichen.

**Generierung:** zeigt `copies(patch, Ausschnitt)`. `buildTiling`, `Tiling`, die Voronoi-Variante und `toFractional` entfallen.

**3D:** `GroupLines` aus `elementsIn`. Torus, `tetrahedron` und `immersion` nehmen die abgeleiteten `translations`.

## Was gelöscht wird

| Datei | Ersatz |
|---|---|
| `groups.ts` | Namen nach `groups/table.ts`. Gitterarten, Parameter und Vertreter entfallen. |
| `possible.ts` | `TRAITS` nach `traits` in der Tabelle; der Rest ist tot. |
| `orbifold.ts` | wird `groups/notation.ts` |
| `canonical.ts` | Patches sind Daten. Die Zeichenform (`OrbifoldDomain`: Kantenpaare, Pfeilrichtung, Klassen der Ecken) bleibt als aus dem Patch abgeleitete Sicht in `groups/domain.ts`, für 2D-Markierungen und 3D-Körper. |
| `inventory.ts` | `vertexCycles`, `elementsIn` |
| `construction.ts`, `group.ts`, `tiling.ts` | `copies`, `translations` |
| `template.ts`, `feedback.ts` | schon jetzt tot |

## Reihenfolge

Jede Phase endet mit grünen Tests, Typprüfung und einem Commit.

1. **Kern und Tabelle:** `geometry/polygon.ts`, `groups/patch.ts`, `scripts/table.ts` und `groups/table.ts`. Tests für alle 17:
   - `check` besteht;
   - Tabelle und Patch stimmen überein;
   - die Kopien überdecken ein Rechteck lückenlos und ohne Überlappung;
   - Kopien pro abgeleiteter Zelle gleich `COPIES_PER_CELL`;
   - `copies` und `elementsIn` stimmen mit der bisherigen Konstruktion überein.

   Nur Ergänzung, nichts bricht.
2. **Einpassen auf die Tabelle.** `fit.test.ts` und `sheet17.test.ts` bleiben grün.
3. **Mosaik und Generierung:** neuer Zustand, Dateiformat, Gruppenauswahl, Fluten.
4. **Analyse:** Zustand, Zeichnung, Abweichungsprüfung, `lattice`-Element streichen.
5. **3D und Export** aus abgeleiteten Verschiebungen.
6. **Aufräumen:** Löschungen, Vergleichstests mit der alten Konstruktion, README, Tutorial-Text.
7. **Umzug in die Ordner** und Aufteilen von `main.ts`, ohne fachliche Änderung.
8. **Browser-Durchlauf:** alle 17 Muster des Beispielblatts durch Analyse, Mosaik, Generierung, 3D, Export und Import, ohne Konsolenfehler; Abweichung wie bisher (p4m etwa 1 %).

## Offene Punkte

- **Fluten bei weitem Herauszoomen:** bis zu 6000 Kopien, darüber die Bitte, hineinzuzoomen. Gemessen: 3524 Kopien von \*632 in 9,5 ms, der Abbruch bei 6000 nach 17 ms – kein Cache nötig.
- **Freies Zeichnen eines Patches:** nicht Teil dieses Plans; `check` liefert dafür später die Meldungen.
