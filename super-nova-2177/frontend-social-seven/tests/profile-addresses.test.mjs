import test from "node:test";
import assert from "node:assert/strict";
import { profilePath, segment, sharePath, siteHost } from "../utils/profileAddresses.mjs";

test("full app, preview and custom origins stay distinct", () => {
  for (const host of ["www.supernova2177.com", "2177.tech", "sn-1.vercel.app", "www.2177.tech", "localhost"]) {
    assert.equal(siteHost(host), true);
  }
  for (const host of ["www.synk.church", "studio.example.org", "2177.tech.example.org", "notvercel.app"]) {
    assert.equal(siteHost(host), false);
  }
});
test("profile links preserve spelling and international names", () => {
  assert.equal(sharePath("syNk", 10), "/@syNk");
  assert.equal(profilePath("/@syNk"), "/users/syNk");
  assert.equal(profilePath("/%40syNk"), "/users/syNk");
  assert.equal(profilePath(sharePath("구구", 6)), "/users/" + encodeURIComponent("구구"));
  assert.equal(profilePath("/about"), null);
  assert.equal(profilePath("/users/name"), null);
});
test("malformed handles cannot turn into routes", () => {
  for (const name of ["..", ".", "a/b", "a\\b", "a?b", "a#b", "a%2Fb"]) assert.equal(segment(name), "");
  assert.equal(profilePath("/@%2F%2Fother.org"), "");
  assert.equal(profilePath("/@%"), "");
});
