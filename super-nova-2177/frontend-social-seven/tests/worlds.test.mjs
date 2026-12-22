import assert from "node:assert/strict";
import test from "node:test";
import { sceneFor, terrainFor, gridFromPixels, lineage } from "../content/universe/world.mjs";
import { arrange } from "../content/universe/atlas.mjs";
import { creatorLink } from "../utils/profileAddresses.mjs";

test("worlds have repeatable terrain and carry constraints through layers", () => {
  const scene = sceneFor("post", ["ice city", "slow", "our friends"]);
  assert.equal(scene.name, "Glacier");
  assert.equal(scene.terrain, "spires");
  assert.equal(scene.speed, 0.55);
  assert.deepEqual(terrainFor(scene), terrainFor(scene));
  assert.notDeepEqual(terrainFor(scene), terrainFor(sceneFor("post", ["ice city", "slow"])));
  assert.equal(sceneFor("바다", ["노을"]).terrain, "sea");
  assert.notEqual(sceneFor("https://one.example", [""]).value, sceneFor("https://two.example", [""]).value);
});

test("photo values drive the terrain and transparent pixels fall back gracefully", () => {
  const scene = sceneFor("", [""]);
  const frame = gridFromPixels(Uint8ClampedArray.from([0, 128, 255, 255, 0, 0, 0, 0]), 2, 1);
  const points = terrainFor(scene, frame);
  assert.equal(points[0][0].color, "#0080ff");
  assert.equal(points[0][20].color, null);
  assert.notEqual(points[0][0].y, terrainFor(scene)[0][0].y);
});

test("lineage contains exactly the selected layer and its ancestors", () => {
  const tree = {
    root: { prompt: "original" },
    forks: [
      { id: 1, parent: 0 },
      { id: 2, parent: 0 },
      { id: 3, parent: 1 },
      { id: 4, parent: 4 },
    ],
  };
  assert.deepEqual(lineage(tree, 3), [tree.root, tree.forks[0], tree.forks[2]]);
  assert.deepEqual(lineage(tree, 4), [tree.root]);
  assert.deepEqual(lineage(tree, 5), [tree.root]);
});

test("map shows only actual edges and safe connected addresses", () => {
  const layout = arrange(
    [{ id: "one" }, { id: "two" }],
    [
      { source: "one", target: "two" },
      { source: "one", target: "missing" },
    ],
  );
  assert.equal(layout.links.length, 1);
  assert.equal(arrange([], []).positions.length, 0);
  assert.equal(
    creatorLink("www.synk.church", "/proposals/2?flight=1"),
    "https://www.synk.church/proposals/2?flight=1",
  );
  for (const host of ["x.com/other", "x.com@evil.com", "https://bad.example", ""])
    assert.equal(creatorLink(host, "/"), "/");
});

test("the sample ocean honors a color over a terrain hint and overrides an earlier layer", () => {
  const ocean = sceneFor("office", ["Ice city", "Calm gold ocean"]);
  assert.equal(ocean.name, "Golden hour");
  assert.equal(ocean.terrain, "sea");
  assert.equal(sceneFor("office", [""]).name, "Solar canyon");
  assert.equal(sceneFor("neon forest", ["moon orbit"]).terrain, "orbit");
});
