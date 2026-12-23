import { describe, expect, it } from "vitest";
import { cleanName, withEnding } from "../../src/shared/savefile";

describe("file names with a fixed ending", () => {
  it("the ending is added whole, also where it was typed along, wholly or in part", () => {
    expect(withEnding("muster", ".tile.svg")).toBe("muster.tile.svg");
    expect(withEnding("muster.tile.svg", ".tile.svg")).toBe("muster.tile.svg");
    expect(withEnding("muster.svg", ".tile.svg")).toBe("muster.tile.svg");
    expect(withEnding("Muster.SVG", ".mosaic.svg")).toBe("Muster.mosaic.svg");
    expect(withEnding("bild.png", ".png")).toBe("bild.png");
    expect(withEnding("sechseck.p6", ".orbifold.svg")).toBe("sechseck.p6.orbifold.svg");
  });
  it("without what file systems refuse; nothing left: a name of its own", () => {
    expect(cleanName(' a/b:c*?"<>| ', ".svg")).toBe("abc");
    expect(withEnding(" / ", ".band.svg")).toBe("datei.band.svg");
    expect(cleanName("x.", ".svg")).toBe("x");
  });
});
