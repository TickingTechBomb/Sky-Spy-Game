// Tests for js/place-search.js (airport search, saved places) and the recenter math in js/sky-math.js.
// Run them with:  node --test tests/*.test.js
// Only public airports appear here. Place names are made up.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// A small pretend browser: enough for these files to load.
function loadPlaces() {
  const storage = {};
  const context = vm.createContext({
    console,
    localStorage: { getItem: (key) => storage[key] ?? null, setItem: (key, value) => { storage[key] = String(value); } },
    document: { addEventListener() {} },
  });
  for (const file of ["js/config.js", "js/sky-math.js", "js/location.js", "js/airports-data.js", "js/place-search.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  }
  return vm.runInContext("({ searchAirports, SavedPlaces, northAfterRecenter })", context);
}

const places = loadPlaces();

test("an airport code finds that airport first, short or long", () => {
  assert.equal(places.searchAirports("ord")[0].icao, "KORD");
  assert.equal(places.searchAirports("KORD")[0].iata, "ORD");
  const ohare = places.searchAirports("ORD")[0];
  assert.ok(Math.abs(ohare.lat - 41.9786) < 0.01 && Math.abs(ohare.lon + 87.9048) < 0.01);
  assert.ok(ohare.groundMeters > 150 && ohare.groundMeters < 250, "ground height comes with it");
});

test("a city finds its airports, big ones first", () => {
  const found = places.searchAirports("Chicago");
  const codes = found.map((airport) => airport.iata);
  assert.ok(codes.includes("ORD") && codes.includes("MDW"), `got ${codes.join(",")}`);
  assert.equal(codes.slice(0, 2).sort().join(","), "MDW,ORD", "the two large airports come before smaller ones");
});

test("one letter finds nothing, and nonsense finds nothing", () => {
  assert.equal(places.searchAirports("O").length, 0);
  assert.equal(places.searchAirports("zzqqxx").length, 0);
});

test("saved places keep their own north, and can be deleted", () => {
  places.SavedPlaces.save({ name: "Test field", lat: 41.9786, lon: -87.9048, groundMeters: 200, northTurn: null });
  places.SavedPlaces.updateNorth("Test field", 12.5);
  assert.equal(places.SavedPlaces.find("Test field").northTurn, 12.5);
  places.SavedPlaces.updateNorth("Not saved", 40);   // not a saved place: nothing happens
  assert.equal(places.SavedPlaces.list().length, 1);
  places.SavedPlaces.remove("Test field");
  assert.equal(places.SavedPlaces.list().length, 0);
});

test("after a recenter, north turns back by the same amount", () => {
  const still = { x: 0, y: 0, z: 0, w: 1 };
  assert.equal(places.northAfterRecenter(30, still), 30);
  const quarterTurn = { x: 0, y: Math.sin(Math.PI / 4), z: 0, w: Math.cos(Math.PI / 4) };   // 90 degrees around "up"
  assert.ok(Math.abs(places.northAfterRecenter(30, quarterTurn) - -60) < 1e-9);
  assert.ok(Math.abs(places.northAfterRecenter(-150, quarterTurn) - 120) < 1e-9, "wraps around");
});
