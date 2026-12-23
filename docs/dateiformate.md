[Dokumentation](README.md) › Dateiformate

# Dateiformate

Alle Dateien von tiler sind **SVG-Zeichnungen**: Jedes Grafikprogramm und jeder Browser zeigt sie. Die genauen Daten
stehen zusätzlich als JSON in einem `<metadata>`-Element; daraus liest tiler sie wieder. Wie etwas aussieht (Farben,
Strichart, Ausgeblendetes), steht als CSS im `<style>` der Zeichnung, getrennt von den Daten. Speichert ein anderes
Programm die Datei ohne die Metadaten, bleibt nur die Zeichnung übrig.

Koordinaten sind die des SVG: x nach rechts, y nach unten. Jedes Format hat `format` und `version` (zurzeit 1).

| Datei | Ansicht | `<metadata id>` | `format` | Beispiel |
|---|---|---|---|---|
| `name.construction.svg` | Konstruktion | `tiler-construction` | `tiler-construction` | [sechseck.construction.svg](dateien/sechseck.construction.svg) |
| `name.<gruppe>.orbifold.svg` | Symmetrie, Orbifold, Parkettierung | `tiler-orbifold` | `tiler-orbifold` | [sechseck.p6m.orbifold.svg](dateien/sechseck.p6m.orbifold.svg), [p4g.orbifold.svg](dateien/p4g.orbifold.svg), [bemalt.p4.orbifold.svg](dateien/bemalt.p4.orbifold.svg) |
| `name.tile.svg` | Parkettierung → Mosaik | `tiler-tiles` | `tiler-tiles` | [sechseck.tile.svg](dateien/sechseck.tile.svg) |
| `name.band.svg` | Parkettierung → Mosaik | `tiler-bands` | `tiler-bands` | [stern.band.svg](dateien/stern.band.svg) |
| `name.mosaic.svg` | Mosaik | `tiler-mosaic` | `tiler-mosaic` | [stern.mosaic.svg](dateien/stern.mosaic.svg) |

Dazu kommen Exporte ohne Daten: PNG und SVG der Parkettierung (der sichtbare Ausschnitt) und des Mosaiks (Rapport oder
Mosaik, etwa [stern-rapport.svg](dateien/stern-rapport.svg)). Sie sind Bilder und lassen sich nicht wieder öffnen.

Die Beispieldateien entstehen beim Erzeugen der Bilder dieser Dokumentation ([Entwicklung](entwicklung.md#bilder-der-dokumentation)).

## Konstruktion (`.construction.svg`)

```xml
<svg viewBox="…">
  <title>…</title>
  <metadata id="tiler-construction">{ "format": "tiler-construction", "version": 1, "steps": [ … ] }</metadata>
  <style>.tag-konstruktionshelfer { display: none } …</style>
  <g …>
    <circle id="k1" data-op="circle" class="curve" …/>   <!-- Kreise; Gruppen als Klassen tag-<gruppe> -->
    <line id="g" data-op="line" class="curve" …/>        <!-- Geraden, bis an den Rand der Zeichnung -->
  </g>
  <circle id="A" data-op="point" class="point" cx="0" cy="0" …/>   <!-- Punkte … -->
  <g …><text class="name">A</text> …</g>                          <!-- … und ihre Namen -->
</svg>
```

Die Metadaten enthalten nur die **Schritte**, ohne Koordinaten ([Euklidische
Konstruktionen](konzepte/euklidische-konstruktionen.md)):

| `op` | Felder | |
|---|---|---|
| `point` | `id`, `tags?` | ein freier Punkt |
| `line` | `through: [p, q]` | die Gerade durch zwei Punkte |
| `circle` | `center`, `through` | der Kreis um `center` durch `through` |
| `intersect` | `of: [x, y]`, `pick: 0 \| 1` | ein Schnittpunkt zweier Linien; `pick` wählt einen der zwei Schnittpunkte, so dass er beim Ziehen nicht springt |

`tags` nennt die Gruppen eines Schritts. Die **Lage der freien Punkte** liest tiler aus der Zeichnung (`cx`, `cy` von `<circle id="A">`):
Verschiebt man dort einen Punkt in einem Grafikprogramm, ist er auch in der Konstruktion verschoben. Ebenso steht das
**Aussehen der Gruppen** nur im CSS: `.tag-<gruppe> { display: none }` blendet aus, `stroke` färbt,
`stroke-dasharray` strichelt; `.name { display: none }` verbirgt die Namen der Punkte.

## Orbifold (`.orbifold.svg`)

Der Dateiname nennt das kristallographische Symbol der Gruppe, etwa `muster.p4m.orbifold.svg`.

```xml
<svg viewBox="…">
  <title>Orbifold *632</title>
  <metadata id="tiler-orbifold">{ "format": "tiler-orbifold", "version": 1, "group": …, "motif": …, "strokes": […] }</metadata>
  <style>.edge … .edge.mirror … .edge.glued …</style>
  <defs>
    <clipPath id="orbifold-clip"><polygon …/></clipPath>   <!-- der Umriss des Orbifolds -->
    <g id="orbifold-painting">…</g>                        <!-- die Malerei, einmal -->
  </defs>
  <g id="orbifold-motif" clip-path="url(#orbifold-clip)">   <!-- Motiv und Malerei, auf den Orbifold beschnitten -->
    <image id="orbifold-image" …/>
    <use href="#orbifold-painting" transform="matrix(…)"/> …   <!-- die Malerei in den angrenzenden Kopien -->
  </g>
  <g id="orbifold-edges"><path class="edge mirror" …/> …</g>   <!-- Spiegel blau, verklebte Kanten gestrichelt -->
</svg>
```

| Feld | |
|---|---|
| `group.patch.conway` | die Gruppe in [Conway-Notation](konzepte/symmetriegruppen.md#conway-notation) |
| `group.patch.polygon` | die Ecken des Orbifolds |
| `group.patch.edges` | je Kante `{ "kind": "mirror" }` oder `{ "kind": "glued", "partner": k, "via": "rotation" \| "translation" \| "glide" }`: verklebt mit Kante k, durch eine Drehung, Verschiebung oder Gleitspiegelung |
| `group.origin` | woher die Gruppe kommt: `analyse` (eingepasst), `table` (gewählt), `file`, `generate` |
| `motif` | `null`, oder `{ "image": "#orbifold-image", "rect": {x, y, w, h} }`: das Bild und wo es liegt. Ein SVG bleibt Vektorgrafik, ein Foto ist ein eingebettetes PNG; das Motiv steckt nur einmal in der Datei |
| `strokes` | die Malerei: je Strich `points`, `color` und `width`, in den Koordinaten des Orbifolds |

Beim Öffnen prüft tiler, dass die Kanten einen gültigen Orbifold der Gruppe bilden (Partner, Längen, Winkel an den
Ecken).

## Kacheln (`.tile.svg`)

```xml
<metadata id="tiler-tiles">{ "format": "tiler-tiles", "version": 1, "tiles": [ … ], "groups": [ … ] }</metadata>
<style>#K1 { fill: #fde9c3; stroke: #1c1917; stroke-dasharray: none }</style>
<g id="tiles">
  <path id="K1" class="tile" d="M … L … A …"/>                 <!-- je Kachel ein Pfad, mit echten Bögen -->
  <g id="KG1" class="tile-group"><path id="KG1-1" …/> …</g>    <!-- zusammengesetzte Kacheln -->
</g>
```

Eine Kachel ist `{ "id", "corners": [{x, y}, …], "edges": […], "look": { "fill", "stroke", "line" } }`. Die Kante i führt
von Ecke i zur nächsten: `{ "kind": "segment" }` gerade, oder `{ "kind": "arc", "center": {x, y}, "clockwise": … }`
auf einem Kreis. `look.line` ist `solid`, `dashed` oder `dotted`; eine Farbe `null` heisst keine. Zusammengesetzte
Kacheln stehen unter `groups` als `{ "id": "KG1", "tiles": [ … ] }`, jeder Teil eine vollständige Kachel.

## Bandlinien (`.band.svg`)

```xml
<metadata id="tiler-bands">{ "format": "tiler-bands", "version": 1, "lines": [ … ], "groups": [ … ] }</metadata>
<g id="bands"><path id="B1" class="band-line" d="…"/> …</g>
```

Eine Bandlinie ist `{ "id", "corners", "edges", "closed" }`, die Kanten wie bei den Kacheln. Offen ist sie ein Weg von
der ersten zur letzten Ecke, geschlossen kehrt sie zur ersten zurück. Breite, Farbe und Kreuzungen hat sie noch nicht;
die bekommt sie im Mosaik. Zusammengesetzte Bänder: `groups` mit `{ "id": "BG1", "lines": [ … ] }`.

## Mosaik (`.mosaic.svg`)

```xml
<metadata id="tiler-mosaic">{ "format": "tiler-mosaic", "version": 1, "library": […], "bands": […], "placements": […], … }</metadata>
<style>.tile-K1 { … } .band-edge { … } .band-fill { … }</style>
<defs><path id="tile-K1" …/> <path id="S1" …/></defs>          <!-- jede Kachel und jeder Strang einmal -->
<g id="mosaic"><use id="P1" class="tile tile-K1" href="#tile-K1" transform="matrix(…)"/> …</g>
<g id="bands">                                                    <!-- je Strang Rand und Inneres -->
  <use class="band-edge" href="#S1"/> <use class="band-fill" href="#S1"/>
  <g id="band-crossings"><g id="crossing-1">…</g> …</g>           <!-- an jeder Kreuzung der obere Strang noch einmal -->
</g>
```

| Feld | |
|---|---|
| `library`, `tileGroups` | die Kacheln der Bibliothek (wie in `.tile.svg`) |
| `bands`, `bandGroups` | die Bandlinien der Bibliothek (wie in `.band.svg`) |
| `placements` | je platziertes Stück `{ "id", "item", "motion": {a, b, c, d, e, f} }`: welches, mit welcher Bewegung (x′ = a·x + c·y + e, y′ = b·x + d·y + f, wie SVG `matrix(a b c d e f)`) |
| `bandLook` | `{ "width", "fill", "edge", "edgeWidth" }`: wie die Bänder aussehen |
| `choices` | die Flechtung: je von Hand entschiedene Kreuzung ihr Ort `at` (in der Zelle des Rapports) und die Richtung `over` des oberen Strangs, als Winkel |
| `rapport` | `{ "origin", "a", "b" }`: die Zelle origin + s·a + t·b, das Mosaik wiederholt sich um jede ganze Kombination von a und b |
