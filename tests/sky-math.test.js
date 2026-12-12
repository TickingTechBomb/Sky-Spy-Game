// Tests for js/sky-math.js. Run them with:  node --test tests/
// Wrong signs (east and west swapped, north turned the wrong way) are the
// easiest mistakes to miss in the headset, so we check them here.
// The test spot is a public airport (Chicago O'Hare), never a home.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Load the browser files into a small pretend browser, then pull out the helpers.
function loadSkyMath() {
  const context = vm.createContext({ console });
  for (const file of ["js/config.js", "js/sky-math.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  }
  return vm.runInContext(
    "({ toEastNorthUp, movementToEastNorthUp, toGameWorld, wrapDegrees, compassBearing, gameBearing, turnOfDirection })",
    context);
}

const sky = loadSkyMath();
const AIRPORT = { lat: 41.9786, lon: -87.9048, height: 200 };
const close = (actual, expected, allowed, message) =>
  assert.ok(Math.abs(actual - expected) <= allowed, `${message}: got ${actual}, wanted ${expected}`);

test("a spot to the north is north, not east or down", () => {
  const enu = sky.toEastNorthUp(AIRPORT, { ...AIRPORT, lat: AIRPORT.lat + 0.1 });
  close(enu.north, 11100, 50, "north meters");
  close(enu.east, 0, 1, "east meters");
  assert.ok(enu.up < 0, "the Earth curves away, so far spots sit a little lower");
});

test("a spot to the east is east", () => {
  const enu = sky.toEastNorthUp(AIRPORT, { ...AIRPORT, lon: AIRPORT.lon + 0.1 });
  assert.ok(enu.east > 8000, "east should be positive");
  close(enu.north, 0, 5, "north meters");
});

test("a plane overhead is straight up", () => {
  const enu = sky.toEastNorthUp(AIRPORT, { ...AIRPORT, height: AIRPORT.height + 3000 });
  close(enu.up, 3000, 0.01, "up meters");
});

test("compass bearings: north 0, east 90, south 180, west 270", () => {
  close(sky.compassBearing({ east: 0, north: 1 }), 0, 1e-9, "north");
  close(sky.compassBearing({ east: 1, north: 0 }), 90, 1e-9, "east");
  close(sky.compassBearing({ east: 0, north: -1 }), 180, 1e-9, "south");
  close(sky.compassBearing({ east: -1, north: 0 }), 270, 1e-9, "west");
});

test("with no north setting, east is to the right (+x) and north is ahead (-z)", () => {
  const east = sky.toGameWorld({ east: 100, north: 0, up: 0 }, 0);
  const north = sky.toGameWorld({ east: 0, north: 100, up: 0 }, 0);
  close(east.x, 100, 1e-9, "east x");
  close(north.z, -100, 1e-9, "north z");
});

test("north setting: game bearing = compass bearing - north turn", () => {
  for (const turn of [-170, -90, -12.5, 0, 30, 90, 179]) {
    for (const bearing of [0, 45, 90, 200, 315]) {
      const enu = { east: Math.sin(bearing * Math.PI / 180), north: Math.cos(bearing * Math.PI / 180), up: 0 };
      const shown = sky.gameBearing(sky.toGameWorld(enu, turn));
      close(sky.wrapDegrees(shown - (bearing - turn)), 0, 1e-6, `bearing ${bearing}, turn ${turn}`);
    }
  }
});

test("north setting matches the way the controller points when sweeping", () => {
  // Point at real north and use that pointing angle as the north setting:
  // real north must then show up straight along that pointing direction.
  const turn = 35;
  const pointing = { x: -Math.sin(turn * Math.PI / 180), y: 0, z: -Math.cos(turn * Math.PI / 180) };
  close(sky.turnOfDirection(pointing), turn, 1e-9, "turn of the pointing direction");
  const north = sky.toGameWorld({ east: 0, north: 1, up: 0 }, turn);
  close(north.x, pointing.x, 1e-9, "north x");
  close(north.z, pointing.z, 1e-9, "north z");
});

test("wrapDegrees keeps angles between -180 and 180", () => {
  close(sky.wrapDegrees(190), -170, 1e-9, "190");
  close(sky.wrapDegrees(-190), 170, 1e-9, "-190");
  close(sky.wrapDegrees(720 + 5), 5, 1e-9, "725");
  close(sky.wrapDegrees(-45), -45, 1e-9, "-45");
});

test("dead reckoning: a plane flying east at 500 knots moves about 257 m each second", () => {
  const move = sky.movementToEastNorthUp(500, 90, 0);
  close(move.east, 257.2, 0.1, "east speed");
  close(move.north, 0, 1e-9, "north speed");
  const climb = sky.movementToEastNorthUp(0, 0, 1000);
  close(climb.up, 5.08, 0.001, "1000 feet a minute");
});
