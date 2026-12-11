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
//
// Passcode: every request must carry a passcode in the X-Sky-Spy-Passcode
// header. The good passcodes live only in a Worker secret named ACCESS_CODES
// (one per person, separated by commas), never in this file or the page.
// If that secret is missing, every request is turned away.
//
// Privacy: it keeps no records. It rounds the location to about
// 1 km before asking adsb.lol, and it never stores where requests come from.
//
// Plane data comes from adsb.lol under the Open Database License (ODbL 1.0).
// Routes and aircraft details come from adsbdb.com.
// ============================================================

const FEED_URL = "https://api.adsb.lol/v2/point";
const RADIUS_NM = 25;          // search radius in nautical miles (about 46 km)
const CACHE_SECONDS = 15;      // reuse an answer for this long, to stay under the feed's daily limit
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

// Read and round the location. Two decimals is about 1 km.
function readPlace(url) {
  const latText = url.searchParams.get("lat");
  const lonText = url.searchParams.get("lon");
  if (latText === null || lonText === null) return null;   // missing
  const lat = Number(latText);
  const lon = Number(lonText);
  const valid = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) return null;
  return { lat: lat.toFixed(2), lon: lon.toFixed(2) };
}

async function getPlanes(place, env, ctx) {
  const cacheKey = new Request(`https://cache.sky-spy/planes/${place.lat}/${place.lon}`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const saved = cache && (await cache.match(cacheKey));
  if (saved) return saved;

  const headers = { "User-Agent": USER_AGENT };
  if (env && env.ADSB_LOL_KEY) headers["x-api-key"] = env.ADSB_LOL_KEY;   // optional free key
  const answer = await fetch(`${FEED_URL}/${place.lat}/${place.lon}/${RADIUS_NM}`, { headers });
  if (!answer.ok) return jsonResponse({ error: "Plane feed said " + answer.status }, answer.status === 429 ? 429 : 502);
  const feed = await answer.json();
  const response = jsonResponse({ planes: (feed.ac || []).map(trimPlane).filter(Boolean), time: Date.now() }, 200);
  response.headers.set("Cache-Control", `public, max-age=${CACHE_SECONDS}`);
  if (cache) ctx.waitUntil(cache.put(cacheKey, response.clone()));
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
  copy.headers.set("Access-Control-Max-Age", "86400");   // browsers ask about the header once a day
  // The Worker's own cache (above) shares answers between asks. Browsers must not
  // keep a copy, so a passcode-checked answer never shows up later without one.
  copy.headers.set("Cache-Control", "no-store");
  copy.headers.set("Vary", "Origin");
  return copy;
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

