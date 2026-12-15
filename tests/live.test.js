// Tests for js/planes-live.js: how real planes are kept, aged and reported.
// Run them with:  node --test tests/*.test.js
// The test spot is a public airport (Chicago O'Hare), never a home.
// The passcode is made up.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const AIRPORT = { lat: 41.9786, lon: -87.9048, groundMeters: 200 };
const START = 1_800_000_000_000;

// A small pretend browser with a clock we control and a pretend plane proxy.
// answers: a list of functions; each ask to the proxy uses the next one.
function loadLiveSource(answers) {
  const clock = { now: START };
  const asks = [];
  const browser = { onLine: true, handlers: {} };   // the pretend internet connection
  const storage = {
    "skySpy.location": JSON.stringify(AIRPORT),
    "skySpy.passcode": "made-up-test-code",
  };
  class FakeDate extends Date {
    static now() { return clock.now; }
  }
  const context = vm.createContext({
    console: { ...console, warn() {} },   // expected feed errors stay quiet
    Date: FakeDate,
    localStorage: { getItem: (key) => storage[key] ?? null, setItem: (key, value) => { storage[key] = String(value); } },
    AFRAME: { registerComponent() {} },
    document: { addEventListener() {}, hidden: false },
    window: { addEventListener: (name, handler) => { browser.handlers[name] = handler; } },
    navigator: browser,
    fetch: async (url) => {
      if (url.endsWith("/health")) return jsonAnswer(200, { cacheWorks: true });   // the one-time cache check
      asks.push(url);
      const next = answers.shift();
      if (!next) throw new Error("no more pretend answers");
      return next(clock.now);
    },
  });
  for (const file of ["js/config.js", "js/sky-math.js", "js/location.js", "js/sky-traffic.js", "js/planes-mock.js", "js/planes-live.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  }
  vm.runInContext("CONFIG.liveDataUrl = 'https://proxy.example/planes'", context);
  const source = vm.runInContext("LivePlaneSource", context);
  return { source, clock, asks, browser };
}

// A jet 10 km north of the airport at 10,000 feet.
function jet(hex, extra) {
  return {
    hex, callsign: hex.toUpperCase(), registration: "", type: "B738", category: "A3",
    lat: AIRPORT.lat + 0.09, lon: AIRPORT.lon, altitudeFt: 10000,
    speedKnots: 300, trackDegrees: 90, climbFtPerMin: 0, seenSecondsAgo: 0, ...extra,
  };
}

// A good answer from a new Worker, made "madeSecondsAgo" before the ask.
function goodAnswer(aircraft, madeSecondsAgo = 0) {
  return (now) => jsonAnswer(200, {
    generatedAt: new Date(now - madeSecondsAgo * 1000).toISOString(),
    attribution: "Plane data: adsb.lol (ODbL 1.0)", stale: false, aircraft,
  });
}

function jsonAnswer(status, body, headers = {}) {
  return { ok: status < 300, status, json: async () => body, headers: { get: (name) => headers[name] ?? null } };
}

const seconds = (n) => n * 1000;

test("a plane's age counts from when the feed heard it, not from when we asked", async () => {
  const { source } = loadLiveSource([goodAnswer([jet("aaa001", { seenSecondsAgo: 2 })], 20)]);
  const planes = await source.getPlanes();
  assert.equal(planes.length, 1);
  assert.ok(Math.abs(planes[0].dataAgeSeconds - 22) < 0.01, `age was ${planes[0].dataAgeSeconds}`);
  const [ageLine, sourceLine] = source.getDataLines();
  assert.match(ageLine, /Data age: 20 s/);
  assert.match(sourceLine, /adsb\.lol/);
});

test("a plane missing from the next answer stays, then fades, then goes", async () => {
  const { source, clock } = loadLiveSource([
    goodAnswer([jet("aaa001"), jet("aaa002")]),
    goodAnswer([jet("aaa001")]),
    goodAnswer([jet("aaa001")]),
    goodAnswer([jet("aaa001")]),
  ]);
  await source.getPlanes();
  clock.now += seconds(30);
  let ids = (await source.getPlanes()).map((plane) => plane.id);
  assert.equal(ids.sort().join(","), "aaa001,aaa002", "kept after one missing answer");
  clock.now += seconds(30);
  const fading = (await source.getPlanes()).find((plane) => plane.id === "aaa002");
  assert.ok(fading.dataAgeSeconds > 45, "old enough to fade");
  clock.now += seconds(31);
  ids = (await source.getPlanes()).map((plane) => plane.id);
  assert.equal(ids.join(","), "aaa001", "gone after 90 seconds");
});

test("when the feed fails, we keep the planes, say so, and wait longer", async () => {
  const { source, clock, asks } = loadLiveSource([
    goodAnswer([jet("aaa001")]),
    () => jsonAnswer(502, { error: "down" }),
  ]);
  await source.getPlanes();
  clock.now += seconds(30);
  const planes = await source.getPlanes();
  assert.equal(planes.length, 1, "the plane we had is still shown");
  assert.match(source.getStatus(), /not answering/);
  clock.now += seconds(30);
  await source.getPlanes();
  assert.equal(asks.length, 2, "no new ask 30 seconds after an error");
});

test("when the feed is busy, we wait as long as it asks", async () => {
  const { source, clock, asks } = loadLiveSource([
    () => jsonAnswer(429, { error: "busy" }, { "Retry-After": "120" }),
    goodAnswer([jet("aaa001")]),
  ]);
  await source.getPlanes();
  assert.match(source.getStatus(), /busy.*120 s/);
  clock.now += seconds(119);
  await source.getPlanes();
  assert.equal(asks.length, 1, "still waiting");
  clock.now += seconds(2);
  assert.equal((await source.getPlanes()).length, 1);
});

test("an empty sky stays empty: no mock planes in live mode", async () => {
  const { source } = loadLiveSource([goodAnswer([])]);
  const planes = await source.getPlanes();
  assert.equal(planes.length, 0);
  assert.match(source.getStatus(), /No real planes/);
});

test("answers from the older Worker (planes and time) still work", async () => {
  const { source } = loadLiveSource([(now) => jsonAnswer(200, { planes: [jet("aaa001")], time: now - seconds(10) })]);
  const planes = await source.getPlanes();
  assert.equal(planes.length, 1);
  assert.ok(Math.abs(planes[0].dataAgeSeconds - 10) < 0.01);
});

test("with no internet we say so, and ask again as soon as it comes back", async () => {
  const { source, clock, asks, browser } = loadLiveSource([goodAnswer([jet("aaa001")]), goodAnswer([jet("aaa001")])]);
  await source.getPlanes();
  browser.onLine = false;
  clock.now += seconds(30);
  await source.getPlanes();
  assert.match(source.getStatus(), /No internet/);
  assert.equal(asks.length, 1, "no ask while offline");
  clock.now += seconds(5);
  browser.onLine = true;
  browser.handlers.online();
  await source.getPlanes();
  assert.equal(asks.length, 2, "asked right away when the connection came back");
  assert.match(source.getStatus(), /Real planes/);
});
