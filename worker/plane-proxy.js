// ============================================================
// SKY SPY PLANE PROXY (a Cloudflare Worker)
// Web pages are not allowed to read the adsb.lol plane feed directly,
// so this tiny server reads it for the game and sends back only the
// fields the game needs.
//
// Ask for planes like this:
//   https://YOUR-WORKER.workers.dev/planes?lat=41.98&lon=-87.90
//
// Privacy: it keeps no records. It rounds the location to about
// 1 km before asking adsb.lol, and it never stores where requests come from.
//
// Plane data comes from adsb.lol under the Open Database License (ODbL 1.0).
// ============================================================

const FEED_URL = "https://api.adsb.lol/v2/point";
const RADIUS_NM = 25;          // search radius in nautical miles (about 46 km)
const CACHE_SECONDS = 15;      // reuse an answer for this long, to stay under the feed's daily limit
const ALLOWED_ORIGINS = [
  "https://tickingtechbomb.github.io",
  "http://localhost:8000",
];

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }), origin);
    const url = new URL(request.url);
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

  const headers = { "User-Agent": "sky-spy-game" };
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
  copy.headers.set("Vary", "Origin");
  return copy;
}
