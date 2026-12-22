// The hidden test for favorite-colors-repair. The runner copies it to
// packages/preview-server/src/manifest.hidden.test.mjs after the agent has finished, so the agent
// never sees it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pruneFavoriteColors } from "./manifest.ts";

const project = (agentSteer) => ({ name: "Fixture", agentSteer });

test("keeps favorites in the custom colors, whatever their case", () => {
  const fixture = project({
    customColors: ["#ff8800", "#00AA55"],
    favoriteColors: ["#FF8800", "#00aa55"],
  });
  pruneFavoriteColors(fixture);
  assert.deepEqual(fixture.agentSteer.favoriteColors, ["#FF8800", "#00AA55"]);
});

test("keeps favorites in the grounding palettes and removes the rest", () => {
  const fixture = project({
    sources: [{ palette: [{ hex: "#112233" }, { hex: "#abcdef" }] }, {}],
    customColors: ["#ff8800"],
    favoriteColors: ["#112233", "#ABCDEF", "#FF8800", "#999999"],
  });
  pruneFavoriteColors(fixture);
  assert.deepEqual(fixture.agentSteer.favoriteColors, ["#112233", "#ABCDEF", "#FF8800"]);
});

test("handles a project with no colors", () => {
  const fixture = project({ favoriteColors: ["#FFFFFF"] });
  pruneFavoriteColors(fixture);
  assert.deepEqual(fixture.agentSteer.favoriteColors, []);
  const empty = project({});
  pruneFavoriteColors(empty);
  assert.deepEqual(empty.agentSteer.favoriteColors, []);
});
