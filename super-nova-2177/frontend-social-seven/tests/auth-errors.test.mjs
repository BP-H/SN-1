import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBackendAuthErrorMessage as format } from "../utils/authSession.js";

test("gateway pages never reach the account dialog", () => {
  for (const error of [
    new Error("<!DOCTYPE html>\n<html><title>526: Invalid SSL certificate</title><body>unauthorized</body></html>"),
    "Proxy failed: <HTML lang='en'>forbidden</HTML>",
    "<h1>Bad gateway</h1>",
    { status: 526 },
    "HTTP 526",
    "Error code 526",
    "Invalid SSL certificate",
  ]) {
    assert.equal(format(error), "The account service is temporarily unavailable. Please try again in a few minutes.");
  }
});

test("preserve useful account errors and the caller's fallback", () => {
  assert.equal(format("Invalid credentials"), "Invalid credentials");
  assert.equal(format(new Error("expired token")), "Session expired - sign in again.");
  assert.equal(format("forbidden"), "Sign in again with the correct account.");
  assert.equal(format(null, "Unable to sign in."), "Unable to sign in.");
});
