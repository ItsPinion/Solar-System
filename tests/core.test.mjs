import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustSimulationTime,
  findSearchMatches,
  formatSimulationTime,
  normalizeSearchText,
} from "../src/core.js";

const catalogue = [
  { name: "Earth", category: "Planet" },
  { name: "Europa", category: "Moon" },
  { name: "Enceladus", category: "Moon" },
  { name: "Ceres", category: "Dwarf planet" },
  { name: "Halley", category: "Comet" },
  { name: "Phobos", category: "Moon" },
  { name: "Dactyl", category: "Moon" },
  { name: "Hiʻiaka", category: "Moon" },
  { name: "Namaka", category: "Moon" },
];

test("normalizes case, whitespace, and diacritics", () => {
  assert.equal(normalizeSearchText("  HIʻiaka  "), "hiʻiaka");
  assert.equal(normalizeSearchText("Éuropa"), "europa");
});

test("returns no matches for an empty query", () => {
  assert.deepEqual(findSearchMatches(catalogue, "   "), []);
});

test("matches object names and categories", () => {
  assert.deepEqual(findSearchMatches(catalogue, "planet").map((item) => item.name), ["Ceres", "Earth"]);
  assert.deepEqual(findSearchMatches(catalogue, "phob").map((item) => item.name), ["Phobos"]);
});

test("ranks name-prefix matches before category or interior matches", () => {
  const results = findSearchMatches(catalogue, "eu");
  assert.equal(results[0].name, "Europa");
});

test("limits results and sorts deterministically", () => {
  const results = findSearchMatches(catalogue, "a", 3);
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((item) => item.name), ["Ceres", "Dactyl", "Earth"]);
});

test("rejects invalid result limits", () => {
  assert.deepEqual(findSearchMatches(catalogue, "a", 0), []);
  assert.deepEqual(findSearchMatches(catalogue, "a", Number.NaN), []);
});

test("formats zero, fractional, and multi-hour simulation times", () => {
  assert.equal(formatSimulationTime(0), "T+ 00:00:00");
  assert.equal(formatSimulationTime(3661.9), "T+ 01:01:01");
  assert.equal(formatSimulationTime(90061), "T+ 25:01:01");
});

test("formats negative and non-finite times safely", () => {
  assert.equal(formatSimulationTime(-12), "T+ 00:00:00");
  assert.equal(formatSimulationTime(Number.NaN), "T+ 00:00:00");
  assert.equal(formatSimulationTime(Number.POSITIVE_INFINITY), "T+ 00:00:00");
});

test("adjusts simulation time forward and backward", () => {
  assert.equal(adjustSimulationTime(12, 10), 22);
  assert.equal(adjustSimulationTime(12, -10), 2);
  assert.equal(adjustSimulationTime(5, -10), 0);
});

test("sanitizes invalid simulation clock inputs", () => {
  assert.equal(adjustSimulationTime(Number.NaN, 5), 5);
  assert.equal(adjustSimulationTime(5, Number.NaN), 5);
  assert.equal(adjustSimulationTime(Number.POSITIVE_INFINITY, 2), 2);
});
