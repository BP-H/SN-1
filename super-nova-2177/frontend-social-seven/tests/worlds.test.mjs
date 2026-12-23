import assert from "node:assert/strict";
import test from "node:test";
import { sceneFor, terrainFor, gridFromPixels, lineage } from "../content/universe/world.mjs";
import { pilot, gatePosition } from "../content/universe/pilot.mjs";
import { arrange, publicActivity } from "../content/universe/atlas.mjs";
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

test("relative touch preserves heading on regrip, ignores secondary fingers and releases cleanly", () => {
  const input = pilot();
  const touch = (clientX, clientY, pointerId = 1) => ({
    pointerId, clientX, clientY, button: 0, pointerType: "touch",
  });
  assert.ok(input.start(touch(19, 650), 390, 820));
  assert.equal(input.move(touch(21, 650)), false);
  assert.equal(input.x, 0);
  input.move(touch(86, 609));
  const { x, y } = input;
  assert.ok(x > 0 && y < 0);
  assert.equal(input.start(touch(330, 44, 2), 390, 820), false);
  input.move(touch(353, 94, 2));
  input.release(2);
  assert.deepEqual([input.x, input.y], [x, y]);
  input.move(touch(305, 615));
  assert.equal(input.x, 1);
  input.move(touch(293, 615));
  assert.ok(input.x < 1);
  const heading = input.x;
  input.release(1);
  assert.equal(input.move(touch(62, 318)), false);
  assert.ok(input.start(touch(326, 85), 390, 820));
  assert.equal(input.x, heading);
  input.stop();
  assert.equal(input.move(touch(16, 84)), false);
});

test("keyboard steering is independent of repeat rate and stops on blur", () => {
  const input = pilot();
  input.key("ArrowLeft", true);
  const tap = input.x;
  input.key("ArrowLeft", true);
  assert.equal(input.x, tap);
  input.advance(.25);
  assert.ok(input.x < tap);
  input.key("ArrowLeft", false);
  input.key("W", true);
  input.advance(.25);
  const { x, y } = input;
  assert.ok(y < 0);
  input.stop();
  input.advance(1);
  assert.deepEqual([input.x, input.y], [x, y]);
});

test("a gate scores the projected triangle at the bird, including its rotation", () => {
  assert.equal(gatePosition(0, 0, 0, 0).aligned, true);
  assert.equal(gatePosition(0, 0, -.6, 0).aligned, true);
  assert.equal(gatePosition(0, 0, .6, 0).aligned, false);
  assert.equal(gatePosition(0, 0, .6, Math.PI).aligned, true);
  for (let i = 0; i < 10; i++) {
    const gate = gatePosition(i, Math.sin(i * 2.4) * .66, Math.sin(i * 3.8) * .58, .14);
    assert.deepEqual(gate, { dx: 0, dy: 0, aligned: true });
  }
  assert.equal(sceneFor("galaxy", []).terrain, "orbit");
});

test("connection summaries accept only counted public activity", () => {
  assert.equal(publicActivity({ replies: 2, votes: 3, comments: 1, follows: 1, messages: 42 }),
    "1 follow · 3 vote links · 2 replies · 1 comment");
  assert.equal(publicActivity({ messages: 3, strength: 45, replies: -3, comments: 0, votes: "x" }), "");
  assert.equal(publicActivity(null), "");
});
