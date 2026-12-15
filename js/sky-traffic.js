// ============================================================
// SKY TRAFFIC: turns aircraft reports into planes in our sky.
// Real planes (planes-live.js) and mock planes (planes-mock.js) both
// send reports that look the same, so both go through this file.
//
// A report looks like the plane proxy's answer:
//   hex, callsign, registration, type ("B738"), category ("A3"),
//   lat, lon, altitudeFt, speedKnots, trackDegrees, climbFtPerMin,
//   heardAt (when the report was true, in milliseconds),
//   origin and destination airport codes (mock planes only).
//
// It also keeps a short memory of where each plane has been, for the
// blue trails. The memory lasts a few minutes and is never saved.
// ============================================================

const EYE_HEIGHT = 1.6;            // meters above the ground
const HISTORY_SECONDS = 180;       // how long the blue trail remembers
const FUTURE_SECONDS = 300;        // how far ahead the grey path guesses
const FUTURE_STEP_SECONDS = 20;    // one grey path point every this many seconds
const TICK_MINUTES = [1, 2, 5];    // marks on the selected plane's grey path
const METERS_PER_MILE = 1609.34;

// ---------- Plane types and glyph shapes ----------

// Turboprops and regional jets, by type code. The feed's size groups cannot tell them apart.
const TURBOPROP_TYPES = ["DH8A", "DH8B", "DH8C", "DH8D", "AT43", "AT45", "AT72", "AT75", "AT76", "C208", "PC12", "B350", "BE20", "SF34", "E120", "SW4"];
const REGIONAL_TYPES = ["CRJ2", "CRJ7", "CRJ9", "CRJX", "E135", "E145", "E170", "E75L", "E75S", "E190"];

// Which glyph to draw: widebody, narrowbody, regional, turboprop, ga, helicopter or unknown.
// "category" is the feed's size group: A1 small, A2 medium, A3 large, A5 heavy, A7 helicopter.
function glyphCategory(typeCode, category) {
  if (category === "A7") return "helicopter";
  if (TURBOPROP_TYPES.includes(typeCode)) return "turboprop";
  if (REGIONAL_TYPES.includes(typeCode)) return "regional";
  if (category === "A1") return "ga";
  if (category === "A2") return "regional";
  if (category === "A3" || category === "A4") return "narrowbody";
  if (category === "A5") return "widebody";
  return glyphFromOurTypes(typeCode);
}

// No size group? Look the type up in our list in config.js.
function glyphFromOurTypes(typeCode) {
  const known = findOurType(typeCode);
  if (!known) return "unknown";
  const kind = known.aircraftType;
  if (/Wide-body|Jumbo|cargo/i.test(kind)) return "widebody";
  if (kind === "Regional jet") return "regional";
  if (kind === "Small plane") return "ga";
  if (/Propeller/.test(kind)) return "turboprop";
  return "narrowbody";
}

// Our entry in config.js for a type code like "B738", or undefined.
function findOurType(typeCode) {
  return CONFIG.planeTypes.find((type) => type.icao && type.icao.includes(typeCode));
}

// Find our drawn model for a type code like "B738", or a plain one of about the same size.
function findPlaneType(typeCode, category) {
  const known = findOurType(typeCode);
  if (known) return known;
  const lookalike = CONFIG.planeTypes.find((type) => type.model === lookalikeForCategory(category));
  return {
    model: typeCode ? "Type " + typeCode : "Mystery plane",
    aircraftType: "Aircraft",
    stars: CONFIG.unknownTypeStars,
    shape: lookalike.shape,
  };
}

function lookalikeForCategory(category) {
  if (category === "A1" || category === "A7") return "Cessna 172";   // small plane or helicopter
  if (category === "A2") return "Embraer E175";
  if (category === "A4") return "Boeing 757";
  if (category === "A5") return "Boeing 787";
  return "Boeing 737-800";
}

// Same flight number start = same color, so each airline gets its own color on the drawing.
function colorForCallsign(callsign) {
  let total = 0;
  for (const letter of callsign.slice(0, 3)) total += letter.charCodeAt(0);
  return CONFIG.airlines[total % CONFIG.airlines.length];
}

// Airline flights have a flight number like "UAL1437". Private planes use their registration.
function flightName(report) {
  if (!report.callsign || report.callsign === report.registration) return "Private flight";
  return "Flight " + report.callsign;
}

// ---------- Where things are ----------

function playerSpot(place) {
  return { lat: place.lat, lon: place.lon, height: (place.groundMeters || 0) + EYE_HEIGHT };
}

// Meters east/north/up from the player, for a plane at a past report.
function reportToEnu(report, place) {
  const there = { lat: report.lat, lon: report.lon, height: report.altitudeFt * FEET_TO_METERS };
  return toEastNorthUp(playerSpot(place), there);
}

// Slide a spot along its movement for some seconds ("dead reckoning").
function moveAlong(enu, move, seconds) {
  return {
    east: enu.east + move.east * seconds,
    north: enu.north + move.north * seconds,
    up: enu.up + move.up * seconds,
  };
}

function reportMovement(report) {
  return movementToEastNorthUp(report.speedKnots || 0, report.trackDegrees || 0, report.climbFtPerMin || 0);
}

// Where the plane is "seconds" after its report.
function enuAfter(report, place, seconds) {
  return moveAlong(reportToEnu(report, place), reportMovement(report), seconds);
}

// East/north/up -> a spot on our sky dome, in the game world.
function enuToSky(enu, northTurn) {
  return placeOnSkyDome(toGameWorld(enu, northTurn));
}

function subtract(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

// ---------- Trails: where planes have been ----------

const TrackHistory = (function () {
  const samples = {};   // hex -> list of { lat, lon, altitudeFt, at }

  // Remember a report. Reports closer than 2 seconds apart add nothing new.
  function remember(report) {
    const list = samples[report.hex] || (samples[report.hex] = []);
    const last = list[list.length - 1];
    if (last && report.heardAt - last.at < 2000) return;
    list.push({ lat: report.lat, lon: report.lon, altitudeFt: report.altitudeFt, at: report.heardAt });
  }

  // Forget old samples, and planes we have not heard about at all.
  function forgetOld(now) {
    for (const hex of Object.keys(samples)) {
      samples[hex] = samples[hex].filter((sample) => now - sample.at < HISTORY_SECONDS * 1000);
      if (samples[hex].length === 0) delete samples[hex];
    }
  }

  function get(hex) {
    return samples[hex] || [];
  }

  return { remember, forgetOld, get };
})();

// ---------- Paths: past (blue) and guessed future (grey) ----------

// Gives back { past: [{ position, ageSeconds }], future: [{ position, aheadSeconds }], ticks: [position] }.
// Positions are on our sky dome, oldest first for the past, soonest first for the future.
function buildPaths(report, place, now, northTurn) {
  const secondsSinceReport = (now - report.heardAt) / 1000;
  const past = TrackHistory.get(report.hex).map((sample) => ({
    position: enuToSky(reportToEnu(sample, place), northTurn).position,
    ageSeconds: (now - sample.at) / 1000,
  }));
  const future = [];
  const ticks = [];
  for (let ahead = 0; ahead <= FUTURE_SECONDS; ahead += FUTURE_STEP_SECONDS) {
    const enu = enuAfter(report, place, secondsSinceReport + ahead);
    if (enu.up < 0) break;   // the guess went below the horizon
    future.push({ position: enuToSky(enu, northTurn).position, aheadSeconds: ahead });
  }
  for (const minutes of TICK_MINUTES) {
    const enu = enuAfter(report, place, secondsSinceReport + minutes * 60);
    if (enu.up >= 0) ticks.push(enuToSky(enu, northTurn).position);
  }
  return { past, future, ticks };
}

// ---------- One report -> one game plane ----------

// Where the plane goes in our sky now, how it moves, and which way its nose points.
function placeInGameSky(report, place, now, northTurn) {
  const seconds = (now - report.heardAt) / 1000;
  const enu = enuAfter(report, place, seconds);
  const world = toGameWorld(enu, northTurn);
  const sky = placeOnSkyDome(world);
  const skyLater = enuToSky(enuAfter(report, place, seconds + 1), northTurn);   // one second on
  return {
    position: sky.position,
    velocity: subtract(skyLater.position, sky.position),
    facing: toGameWorld(reportMovement(report), northTurn),
    shrink: sky.shrink,
    trueDistance: Math.hypot(world.x, world.y, world.z),
  };
}

// Altitude, speed and route facts for labels and the info panel.
function trafficFacts(report, now) {
  const seconds = (now - report.heardAt) / 1000;
  return {
    hex: report.hex,
    callsign: report.callsign,
    typeCode: report.type,
    altitudeFt: Math.max(0, report.altitudeFt + (report.climbFtPerMin || 0) * seconds / 60),
    speedKnots: report.speedKnots,
    climbFtPerMin: report.climbFtPerMin || 0,
    origin: report.origin || "",
    destination: report.destination || "",
  };
}

function toGamePlane(report, place, now, isLive) {
  const type = findPlaneType(report.type, report.category);
  const colors = colorForCallsign(report.callsign || report.hex);
  const northTurn = PlayerLocation.northTurn();
  const sky = placeInGameSky(report, place, now, northTurn);
  const facts = trafficFacts(report, now);
  return {
    id: report.hex,
    tailNumber: report.registration || report.hex.toUpperCase(),
    aircraftType: type.aircraftType,
    model: type.model,
    airline: flightName(report),
    picture: { shape: type.shape, color: colors.color, bodyColor: colors.bodyColor },
    stars: type.stars,
    glyph: glyphCategory(report.type, report.category),
    position: sky.position,
    velocity: sky.velocity,
    facing: sky.facing,   // which way the nose points
    displayScale: sky.shrink * CONFIG.liveSizeBoost,
    source: isLive ? "live" : "mock",
    trueDistance: sky.trueDistance,   // meters away in real life
    dataAgeSeconds: Math.max(0, (now - report.heardAt) / 1000),   // since the plane last reported
    traffic: facts,                   // altitude, speed and route for labels and the panel
    live: isLive ? facts : undefined, // only real planes can be looked up online
    paths: buildPaths(report, place, now, northTurn),
    caughtAt: null,
    timesCaught: 0,
  };
}

// Turn reports into game planes. Keep the closest ones above the horizon.
function reportsToGamePlanes(reports, place, now, isLive) {
  TrackHistory.forgetOld(now);
  return reports
    .map((report) => toGamePlane(report, place, now, isLive))
    .filter((plane) => plane.position.y > 0)
    .sort((a, b) => a.trueDistance - b.trueDistance)
    .slice(0, CONFIG.maxPlanes);
}
