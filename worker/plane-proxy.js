// ============================================================
// SKY SPY PLANE PROXY (a Cloudflare Worker)
// Web pages are not allowed to read the adsb.lol plane feed directly,
// so this tiny server reads it for the game and sends back only the
// fields the game needs.
//
// Ask for planes like this:
//   https://YOUR-WORKER.workers.dev/planes?lat=41.98&lon=-87.90
// Ask about one plane (route, make and model) like this:
//   https://YOUR-WORKER.workers.dev/info?hex=adab36&callsign=DAL1321
// Check that the shared cache works (Cloudflare's notes disagree on workers.dev):
//   https://YOUR-WORKER.workers.dev/health   (the game asks once and shows the answer)
//
// Passcode: every request must carry a passcode in the X-Sky-Spy-Passcode
// header. The good passcodes live only in a Worker secret named ACCESS_CODES
// (one per person, separated by commas), never in this file or the page.
// If that secret is missing, every request is turned away.
//
// Tiles: it snaps each location to a grid square ("tile") about 28 km
// across and asks adsb.lol about the whole square. Everyone in the same
// square shares one answer for 30 seconds, which saves the feed's daily limit.
// If the feed fails, it sends the last good answer for up to 5 minutes,
// marked "stale", so planes do not vanish at once.
//
// Privacy: it keeps no records. adsb.lol only ever sees the middle of a
// tile, never where you are, and the Worker never stores where requests come from.
//
// Plane data comes from adsb.lol under the Open Database License (ODbL 1.0).
// Routes and aircraft details come from adsbdb.com.
// ============================================================

const FEED_URL = "https://api.adsb.lol/v2/point";
const TILE_DEGREES = 0.25;     // tile size: a quarter degree, about 28 km north to south
const NEAR_RADIUS_NM = 25;     // planes this close to any spot in a tile are included...
const TILE_RADIUS_NM = 36;     // ...so we ask this far from the tile's middle (25 plus the middle-to-corner distance)
const CACHE_SECONDS = 30;      // share an answer for this long, to stay under the feed's daily limit
const LAST_GOOD_SECONDS = 300; // if the feed fails, send the last good answer, marked stale, for this long
const PROVIDER = "adsb.lol";
const ATTRIBUTION = "Plane data: adsb.lol (ODbL 1.0)";
const INFO_CACHE_SECONDS = 3600;   // plane details rarely change, so keep them an hour
const ADSBDB_URL = "https://api.adsbdb.com/v0";
const USER_AGENT = "sky-spy-game";   // tells the data sites who is asking
const PASSCODE_HEADER = "X-Sky-Spy-Passcode";
const ALLOWED_ORIGINS = [
  "https://tickingtechbomb.github.io",
  "http://localhost:8000",
];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), origin);
    if (!hasGoodPasscode(request, env)) {
      return withCors(jsonResponse({ error: "Passcode not accepted" }, 401), origin);
    }
    const url = new URL(request.url);
    if (url.pathname === "/info") return withCors(await getInfoSafely(url, ctx), origin);
    if (url.pathname === "/health") return withCors(await checkCache(), origin);
    if (url.pathname !== "/planes") return withCors(jsonResponse({ error: "Not found" }, 404), origin);
    const place = readPlace(url);
    if (!place) return withCors(jsonResponse({ error: "Send lat and lon" }, 400), origin);
    try {
      return withCors(await getPlanes(place, env, ctx), origin);
    } catch (error) {
      console.error("Plane feed failed:", error.message);
      return withCors(jsonResponse({ error: "Plane feed is not answering" }, 502), origin);
    }
  },
};

// ---------- Passcode ----------

// Is the passcode in the request one of the codes in the ACCESS_CODES secret?
function hasGoodPasscode(request, env) {
  const secret = (env && env.ACCESS_CODES) || "";
  const goodCodes = secret.split(",").map((code) => code.trim()).filter(Boolean);   // drop blanks
  if (goodCodes.length === 0) return false;   // no secret set up yet: let nobody in
  const given = (request.headers.get(PASSCODE_HEADER) || "").trim();
  return goodCodes.some((code) => sameText(code, given));
}

// Compare two pieces of text, always checking every letter. A quick
// "stop at the first wrong letter" check can leak hints about the code.
function sameText(a, b) {
  let difference = a.length ^ b.length;
  const longest = Math.max(a.length, b.length);
  for (let i = 0; i < longest; i++) {
    difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return difference === 0;
}

// ---------- /planes: planes near a place ----------

// Read the location and snap it to the middle of its tile.
function readPlace(url) {
  const latText = url.searchParams.get("lat");
  const lonText = url.searchParams.get("lon");
  if (latText === null || lonText === null) return null;   // missing
  const lat = Number(latText);
  const lon = Number(lonText);
  const valid = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) return null;
  return { lat: tileMiddle(lat), lon: tileMiddle(lon) };
}

function tileMiddle(degrees) {
  return ((Math.floor(degrees / TILE_DEGREES) + 0.5) * TILE_DEGREES).toFixed(3);
}

async function getPlanes(place, env, ctx) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const freshKey = new Request(`https://cache.sky-spy/tile/${place.lat}/${place.lon}`);
  const lastGoodKey = new Request(`https://cache.sky-spy/tile-last-good/${place.lat}/${place.lon}`);
  const saved = cache && (await cache.match(freshKey));
  if (saved) return saved;

  const feed = await askFeed(place, env);
  if (feed.error) {
    const stale = cache && (await staleCopy(cache, lastGoodKey, feed.error));
    return stale || feedError(feed);
  }

  const response = jsonResponse(tileAnswer(place, feed.aircraft, false), 200);
  if (cache) {
    ctx.waitUntil(cache.put(freshKey, withCacheTime(response.clone(), CACHE_SECONDS)));
    ctx.waitUntil(cache.put(lastGoodKey, withCacheTime(response.clone(), LAST_GOOD_SECONDS)));
  }
  return response;
}

// Ask adsb.lol about one tile. Gives back { aircraft } or { error, status, retryAfter }.
async function askFeed(place, env) {
  const headers = { "User-Agent": USER_AGENT };
  if (env && env.ADSB_LOL_KEY) headers["x-api-key"] = env.ADSB_LOL_KEY;   // optional free key
  let answer;
  try {
    answer = await fetch(`${FEED_URL}/${place.lat}/${place.lon}/${TILE_RADIUS_NM}`, { headers });
  } catch (error) {
    return { error: "Plane feed is not answering", status: 502 };   // no network, or the feed is down
  }
  if (!answer.ok) {
    return { error: "Plane feed said " + answer.status, status: answer.status, retryAfter: answer.headers.get("Retry-After") };
  }
  const feed = await answer.json();
  return { aircraft: (feed.ac || []).map(trimPlane).filter(Boolean) };
}

// Every answer says where it is from, when it was made, and whether it is old.
function tileAnswer(place, aircraft, stale) {
  return {
    center: { lat: Number(place.lat), lon: Number(place.lon) },
    radiusNm: TILE_RADIUS_NM,
    nearRadiusNm: NEAR_RADIUS_NM,
    generatedAt: new Date().toISOString(),
    provider: PROVIDER,
    attribution: ATTRIBUTION,
    stale: stale,
    aircraft: aircraft,
  };
}

// The last good answer, marked stale, or null if there is none.
// Its generatedAt stays the old time, so the game knows how old the planes are.
async function staleCopy(cache, lastGoodKey, error) {
  const lastGood = await cache.match(lastGoodKey);
  if (!lastGood) return null;
  const body = await lastGood.json();
  return jsonResponse({ ...body, stale: true, error: error }, 200);
}

// No last good answer: pass on "too many asks" (429) so the game waits, otherwise 502.
function feedError(feed) {
  const busy = feed.status === 429;
  const response = jsonResponse({ error: feed.error, provider: PROVIDER, attribution: ATTRIBUTION }, busy ? 429 : 502);
  if (busy && feed.retryAfter) response.headers.set("Retry-After", feed.retryAfter);
  return response;
}

function withCacheTime(response, seconds) {
  response.headers.set("Cache-Control", `public, max-age=${seconds}`);
  return response;
}

// Keep only what the game uses. Skip planes with no position or on the ground.
function trimPlane(ac) {
  if (typeof ac.lat !== "number" || typeof ac.lon !== "number") return null;
  if (typeof ac.alt_baro !== "number") return null;   // "ground" or missing
  return {
    hex: ac.hex,
    callsign: (ac.flight || "").trim(),
    registration: ac.r || "",
    type: ac.t || "",
    category: ac.category || "",
    lat: ac.lat,
    lon: ac.lon,
    altitudeFt: ac.alt_geom ?? ac.alt_baro,   // height above sea level, in feet
    speedKnots: ac.gs ?? 0,
    trackDegrees: ac.track ?? 0,              // direction of travel, 0 = north
    climbFtPerMin: ac.baro_rate ?? ac.geom_rate ?? 0,
    seenSecondsAgo: ac.seen_pos ?? 0,
  };
}

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: { "Content-Type": "application/json" },
  });
}

// Only our game's web pages may read the answer.
function withCors(response, origin) {
  const copy = new Response(response.body, response);
  if (ALLOWED_ORIGINS.includes(origin)) copy.headers.set("Access-Control-Allow-Origin", origin);
  copy.headers.set("Access-Control-Allow-Methods", "GET, OPTIONS");
  copy.headers.set("Access-Control-Allow-Headers", PASSCODE_HEADER);
  copy.headers.set("Access-Control-Expose-Headers", "Retry-After");   // so the game can read how long to wait
  copy.headers.set("Access-Control-Max-Age", "86400");   // browsers ask about the header once a day
  // The Worker's own cache (above) shares answers between asks. Browsers must not
  // keep a copy, so a passcode-checked answer never shows up later without one.
  copy.headers.set("Cache-Control", "no-store");
  copy.headers.set("Vary", "Origin");
  return copy;
}

// ---------- /health: does the shared cache keep answers? ----------

// Save a tiny made-up answer in the cache and read it straight back.
// No plane data, no location. If it does not come back, tiles are not shared.
async function checkCache() {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (!cache) return jsonResponse({ cacheWorks: false }, 200);
  try {
    const key = new Request("https://cache.sky-spy/health-check");
    const stamp = String(Date.now());
    await cache.put(key, withCacheTime(new Response(stamp), 60));
    const saved = await cache.match(key);
    return jsonResponse({ cacheWorks: Boolean(saved) && (await saved.text()) === stamp }, 200);
  } catch (error) {
    console.error("Cache check failed:", error.message);
    return jsonResponse({ cacheWorks: false }, 200);
  }
}

// ---------- /info: route, make and model for one plane ----------

async function getInfo(url, ctx) {
  const hex = (url.searchParams.get("hex") || "").toLowerCase();
  const callsign = (url.searchParams.get("callsign") || "").toUpperCase();
  if (!/^[0-9a-f]{6}$/.test(hex)) return jsonResponse({ error: "Send a 6-letter hex code" }, 400);
  if (callsign && !/^[A-Z0-9]{2,8}$/.test(callsign)) return jsonResponse({ error: "Bad callsign" }, 400);

  const cacheKey = new Request(`https://cache.sky-spy/info/${hex}/${callsign}`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const saved = cache && (await cache.match(cacheKey));
  if (saved) return saved;

  // Ask both at once. If one fails, the other still shows.
  const [aircraft, route] = await Promise.all([lookUpAircraft(hex), lookUpRoute(callsign)]);
  const response = jsonResponse({ aircraft, route }, 200);
  response.headers.set("Cache-Control", `public, max-age=${INFO_CACHE_SECONDS}`);
  if (cache) ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

// Like getInfo, but if something breaks we still send a clear answer.
async function getInfoSafely(url, ctx) {
  try {
    return await getInfo(url, ctx);
  } catch (error) {
    console.error("Plane info failed:", error.message);
    return jsonResponse({ error: "Plane info is not answering" }, 502);
  }
}

// Read JSON from a website. Gives back null if anything goes wrong.
async function fetchJson(address) {
  try {
    const answer = await fetch(address, { headers: { "User-Agent": USER_AGENT } });
    if (!answer.ok) return null;
    return await answer.json();
  } catch (error) {
    console.error("Lookup failed:", address, error.message);
    return null;
  }
}

// Make and model. We leave out the owner, because small planes are often owned by private people.
async function lookUpAircraft(hex) {
  const data = await fetchJson(`${ADSBDB_URL}/aircraft/${hex}`);
  const aircraft = data && data.response && data.response.aircraft;
  if (!aircraft) return null;
  return { manufacturer: aircraft.manufacturer || "", type: aircraft.type || "" };
}

// Where the flight is going. This is a best guess from the flight number.
async function lookUpRoute(callsign) {
  if (!callsign) return null;
  const data = await fetchJson(`${ADSBDB_URL}/callsign/${callsign}`);
  const route = data && data.response && data.response.flightroute;
  if (!route) return null;
  return {
    airline: route.airline ? route.airline.name : "",
    from: describeAirport(route.origin),
    to: describeAirport(route.destination),
  };
}

function describeAirport(airport) {
  if (!airport) return null;
  return { code: airport.iata_code || airport.icao_code || "", city: airport.municipality || "", name: airport.name || "" };
}

