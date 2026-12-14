// Tests for js/sky-traffic.js and the label picker in js/sky-view.js.
// Run them with:  node --test tests/*.test.js
// The test spot is a public airport (Chicago O'Hare), never a home.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// A small pretend browser: enough for these files to load.
function loadTraffic() {
  const storage = {};
  const context = vm.createContext({
    console,
    localStorage: { getItem: (key) => storage[key] ?? null, setItem: (key, value) => { storage[key] = String(value); } },
    AFRAME: { registerComponent() {} },
    document: { addEventListener() {} },   // the location screen waits for the page; there is none here
  });
  for (const file of ["js/config.js", "js/sky-math.js", "js/location.js", "js/sky-traffic.js", "js/sky-view.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  }
  return vm.runInContext(
    "({ enuAfter, reportToEnu, buildPaths, glyphCategory, TrackHistory, pickLabeledPlanes, reportsToGamePlanes, FUTURE_STEP_SECONDS, TICK_MINUTES })",
    context);
}

const sky = loadTraffic();
const AIRPORT = { lat: 41.9786, lon: -87.9048, groundMeters: 200 };
const NOW = 1_800_000_000_000;
const close = (actual, expected, allowed, message) =>
  assert.ok(Math.abs(actual - expected) <= allowed, `${message}: got ${actual}, wanted ${expected}`);

// A jet 10 km north of the airport, flying east at 500 knots, climbing 1,000 feet a minute.
function jetReport(extra) {
  return {
    hex: "test1", callsign: "TST1", type: "B738", category: "A3",
    lat: AIRPORT.lat + 0.09, lon: AIRPORT.lon, altitudeFt: 10000,
    speedKnots: 500, trackDegrees: 90, climbFtPerMin: 1000, heardAt: NOW, ...extra,
  };
}

for (const seconds of [5, 30, 60]) {
  test(`dead reckoning moves a 500 knot jet the right distance in ${seconds} seconds`, () => {
    const start = sky.reportToEnu(jetReport(), AIRPORT);
    const later = sky.enuAfter(jetReport(), AIRPORT, seconds);
    close(later.east - start.east, 257.2 * seconds, 0.5 * seconds, "meters east");
    close(later.north - start.north, 0, 0.01, "meters north");
    close(later.up - start.up, 5.08 * seconds, 0.01 * seconds, "meters up");
  });
}

test("the grey path starts at the plane and steps forward in even time steps", () => {
  const paths = sky.buildPaths(jetReport(), AIRPORT, NOW, 0);
  assert.equal(paths.future[0].aheadSeconds, 0);
  assert.equal(paths.future[1].aheadSeconds, sky.FUTURE_STEP_SECONDS);
  assert.equal(paths.ticks.length, sky.TICK_MINUTES.length, "one mark for each of +1, +2 and +5 minutes");
  // Flying east: each step is further to the right (+x) in the game world.
  assert.ok(paths.future[1].position.x > paths.future[0].position.x);
});

test("the grey path stops when the guess goes below the horizon", () => {
  const descending = jetReport({ altitudeFt: 1500, climbFtPerMin: -3000 });
  const paths = sky.buildPaths(descending, AIRPORT, NOW, 0);
  assert.ok(paths.future.length < 5, `expected a short path, got ${paths.future.length} points`);
  assert.ok(paths.future.every((point) => point.position.y >= 0));
});

test("the blue trail remembers reports and forgets them after a few minutes", () => {
  sky.TrackHistory.remember(jetReport({ hex: "trail", heardAt: NOW - 200000 }));
  sky.TrackHistory.remember(jetReport({ hex: "trail", heardAt: NOW - 30000 }));
  sky.TrackHistory.remember(jetReport({ hex: "trail", heardAt: NOW - 29000 }));   // too close to the last one
  sky.TrackHistory.forgetOld(NOW);
  assert.equal(sky.TrackHistory.get("trail").length, 1, "only the 30-second-old sample stays");
});

test("glyph shapes follow the plane type and size group", () => {
  assert.equal(sky.glyphCategory("B789", "A5"), "widebody");
  assert.equal(sky.glyphCategory("B738", "A3"), "narrowbody");
  assert.equal(sky.glyphCategory("E75L", "A3"), "regional");
  assert.equal(sky.glyphCategory("DH8D", "A2"), "turboprop");
  assert.equal(sky.glyphCategory("C172", "A1"), "ga");
  assert.equal(sky.glyphCategory("EC35", "A7"), "helicopter");
  assert.equal(sky.glyphCategory("B77W", ""), "widebody", "no size group: use our type list");
  assert.equal(sky.glyphCategory("ZZZZ", ""), "unknown");
});

test("planes below the horizon are left out, and the closest come first", () => {
  const reports = [
    jetReport({ hex: "far", lat: AIRPORT.lat + 0.3 }),
    jetReport({ hex: "near", lat: AIRPORT.lat + 0.05 }),
    jetReport({ hex: "under", lat: AIRPORT.lat + 1.5, altitudeFt: 500 }),   // behind the curve of the Earth
  ];
  const planes = sky.reportsToGamePlanes(reports, AIRPORT, NOW, false);
  assert.deepEqual(planes.map((plane) => plane.id), ["near", "far"]);
  assert.equal(planes[0].live, undefined, "mock planes are never looked up online");
});

test("labels skip planes crowded next to one already labeled, but never the picked one", () => {
  const plane = (id, x, distance) => ({ id, position: { x, y: 100, z: -300 }, trueDistance: distance });
  const planes = [plane("a", 0, 1000), plane("b", 1, 2000), plane("c", 200, 3000), plane("picked", 2, 9000)];
  const labeled = sky.pickLabeledPlanes(planes, "picked", "normal");
  assert.ok(labeled.has("picked"));
  assert.ok(labeled.has("c"), "far apart in the sky: gets a label");
  assert.ok(!labeled.has("a") || !labeled.has("b"), "a and b sit together: at most one label");
});
