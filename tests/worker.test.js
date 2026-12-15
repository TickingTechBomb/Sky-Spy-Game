// Tests for worker/plane-proxy.js, with a pretend feed and a pretend cache.
// Run them with:  node --test tests/*.test.js
// Test spots are near a public airport (Chicago O'Hare). Passcodes are made up.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const GOOD_CODE = "made-up-code-one";
const ENV = { ACCESS_CODES: `${GOOD_CODE}, made-up-code-two` };
const ORIGIN = "http://localhost:8000";

// A pretend Cloudflare cache that keeps answers until a test throws them out.
function pretendCache() {
  const saved = new Map();
  return {
    saved,
    async match(request) {
      const response = saved.get(request.url);
      return response ? response.clone() : undefined;
    },
    async put(request, response) {
      saved.set(request.url, response);
    },
    forgetFresh() {
      for (const key of saved.keys()) if (key.includes("/tile/")) saved.delete(key);
    },
  };
}

// The pretend feed answers with the next item in "feedAnswers".
function setUp(feedAnswers) {
  const cache = pretendCache();
  const feedAsks = [];
  globalThis.caches = { default: cache };
  globalThis.fetch = async (url) => {
    feedAsks.push(url);
    const next = feedAnswers.shift();
    if (!next) throw new Error("no more pretend feed answers");
    return next();
  };
  return { cache, feedAsks };
}

const ctx = { waitUntil: (promise) => promise };

async function loadWorker() {
  const module = await import(pathToFileURL(path.join(__dirname, "..", "worker", "plane-proxy.js")));
  return module.default;
}

function askForPlanes(lat, lon, code = GOOD_CODE) {
  return new Request(`https://proxy.example/planes?lat=${lat}&lon=${lon}`, {
    headers: { "X-Sky-Spy-Passcode": code, Origin: ORIGIN },
  });
}

const feedWithOnePlane = () => Response.json({
  ac: [{ hex: "abc123", flight: "TST1  ", t: "B738", lat: 42.0, lon: -87.9, alt_baro: 9000, gs: 300, track: 90, seen_pos: 1 }],
});

test("nearby spots share one tile and one feed ask", async () => {
  const worker = await loadWorker();
  const { feedAsks } = setUp([feedWithOnePlane]);
  const first = await worker.fetch(askForPlanes(41.98, -87.90), ENV, ctx);
  const second = await worker.fetch(askForPlanes(41.92, -87.81), ENV, ctx);
  assert.equal(feedAsks.length, 1, "the second spot used the shared answer");
  assert.match(feedAsks[0], /\/point\/41\.875\/-87\.875\/36$/, "the feed sees only the tile's middle");
  const body = await first.json();
  assert.equal(body.attribution, "Plane data: adsb.lol (ODbL 1.0)");
  assert.equal(body.stale, false);
  assert.ok(Date.parse(body.generatedAt) > 0);
  assert.equal(body.aircraft[0].callsign, "TST1");
  assert.equal(second.headers.get("Access-Control-Allow-Origin"), ORIGIN);
});

test("when the feed fails, the last good answer comes back marked stale", async () => {
  const worker = await loadWorker();
  const { cache } = setUp([feedWithOnePlane, () => new Response("down", { status: 503 })]);
  await worker.fetch(askForPlanes(41.98, -87.90), ENV, ctx);
  cache.forgetFresh();   // 30 seconds later: the fresh answer has run out
  const answer = await worker.fetch(askForPlanes(41.98, -87.90), ENV, ctx);
  const body = await answer.json();
  assert.equal(answer.status, 200);
  assert.equal(body.stale, true);
  assert.equal(body.aircraft.length, 1);
});

test("a busy feed with no saved answer passes on 429 and how long to wait", async () => {
  const worker = await loadWorker();
  setUp([() => new Response("busy", { status: 429, headers: { "Retry-After": "90" } })]);
  const answer = await worker.fetch(askForPlanes(41.98, -87.90), ENV, ctx);
  assert.equal(answer.status, 429);
  assert.equal(answer.headers.get("Retry-After"), "90");
  assert.match(answer.headers.get("Access-Control-Expose-Headers"), /Retry-After/);
});

test("a wrong passcode is turned away before the feed is asked", async () => {
  const worker = await loadWorker();
  const { feedAsks } = setUp([feedWithOnePlane]);
  const answer = await worker.fetch(askForPlanes(41.98, -87.90, "not-a-real-code"), ENV, ctx);
  assert.equal(answer.status, 401);
  assert.equal(feedAsks.length, 0);
});

test("the cache check needs a passcode and says whether the cache keeps answers", async () => {
  const worker = await loadWorker();
  const { feedAsks } = setUp([]);
  const ask = (code) => new Request("https://proxy.example/health", { headers: { "X-Sky-Spy-Passcode": code, Origin: ORIGIN } });
  assert.equal((await worker.fetch(ask("not-a-real-code"), ENV, ctx)).status, 401);
  const answer = await worker.fetch(ask(GOOD_CODE), ENV, ctx);
  assert.deepEqual(await answer.json(), { cacheWorks: true });
  assert.equal(feedAsks.length, 0, "the check never asks the plane feed");
});
