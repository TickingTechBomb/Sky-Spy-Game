// ============================================================
// LIVE PLANE SOURCE: real planes flying near you right now.
// It asks our plane proxy (see worker/) every few seconds. Between
// answers, it moves each plane forward using its speed, direction and
// climb rate ("dead reckoning"), so the planes glide smoothly.
// If the proxy fails or no planes are nearby, it uses pretend planes.
//
// Plane data: adsb.lol, Open Database License (ODbL 1.0).
// ============================================================

const EYE_HEIGHT = 1.6;          // meters above the ground
const OLDEST_DATA_SECONDS = 60;  // forget a plane we have not heard about for this long

const LivePlaneSource = (function () {
  let feedPlanes = [];      // the latest real planes from the proxy
  let lastAskTime = 0;
  let status = "Looking for real planes...";
  let passcodeRejected = false;  // true after the proxy turns our passcode down

  // Ask the proxy for planes, but not more often than livePollSeconds.
  async function askProxyIfDue(place) {
    const now = Date.now();
    if (document.hidden) return;   // page not showing: do not use up the daily limit
    if (now - lastAskTime < CONFIG.livePollSeconds * 1000) return;
    lastAskTime = now;
    const url = `${CONFIG.liveDataUrl}?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`;
    const answer = await fetch(url, { headers: passcodeHeaders() });
    if (answer.status === 401) {
      passcodeRejected = true;   // stop asking until a new passcode is saved
      return;
    }
    if (!answer.ok) throw new Error("The plane proxy said " + answer.status);
    const data = await answer.json();
    feedPlanes = (data.planes || []).map((plane) => ({ ...plane, heardAt: now - plane.seenSecondsAgo * 1000 }));
  }

  // Find our model for a type code like "B738", or make a plain one.
  function findPlaneType(typeCode, category) {
    const known = CONFIG.planeTypes.find((type) => type.icao && type.icao.includes(typeCode));
    if (known) return known;
    const lookalike = CONFIG.planeTypes.find((type) => type.model === lookalikeForCategory(category));
    return {
      model: typeCode ? "Type " + typeCode : "Mystery plane",
      aircraftType: "Aircraft",
      stars: CONFIG.unknownTypeStars,
      shape: lookalike.shape,
    };
  }

  // The feed sorts planes by size. Pick one of our models that is about the same size.
  function lookalikeForCategory(category) {
    if (category === "A1" || category === "A7") return "Cessna 172";   // small plane or helicopter
    if (category === "A2") return "Embraer E175";
    if (category === "A4") return "Boeing 757";
    if (category === "A5") return "Boeing 787";
    return "Boeing 737-800";
  }

  // Same flight number start = same color, so each airline gets its own color.
  function colorForCallsign(callsign) {
    const prefix = callsign.slice(0, 3);
    let total = 0;
    for (const letter of prefix) total += letter.charCodeAt(0);
    return CONFIG.airlines[total % CONFIG.airlines.length];
  }

  // Where the plane is now in meters east/north/up from the player.
  function whereIsItNow(raw, place, now) {
    const seconds = (now - raw.heardAt) / 1000;
    const here = { lat: place.lat, lon: place.lon, height: (place.groundMeters || 0) + EYE_HEIGHT };
    const there = { lat: raw.lat, lon: raw.lon, height: raw.altitudeFt * FEET_TO_METERS };
    const start = toEastNorthUp(here, there);
    const move = movementToEastNorthUp(raw.speedKnots, raw.trackDegrees, raw.climbFtPerMin);
    return { now: moveAlong(start, move, seconds), move: move };
  }

  // Slide a spot along its movement for some seconds.
  function moveAlong(enu, move, seconds) {
    return {
      east: enu.east + move.east * seconds,
      north: enu.north + move.north * seconds,
      up: enu.up + move.up * seconds,
    };
  }

  // Where the plane goes in our game sky, how it moves, and which way its nose points.
  function placeInGameSky(raw, place, now) {
    const { now: enu, move } = whereIsItNow(raw, place, now);
    const northTurn = PlayerLocation.northTurn();
    const world = toGameWorld(enu, northTurn);
    const sky = placeOnSkyDome(world);
    // Where it will be in one second, so the game can glide it along.
    const skyLater = placeOnSkyDome(toGameWorld(moveAlong(enu, move, 1), northTurn));
    return {
      position: sky.position,
      velocity: subtract(skyLater.position, sky.position),
      facing: toGameWorld(move, northTurn),
      shrink: sky.shrink,
      trueDistance: Math.hypot(world.x, world.y, world.z),
    };
  }

  function toGamePlane(raw, place, now) {
    const type = findPlaneType(raw.type, raw.category);
    const colors = colorForCallsign(raw.callsign || raw.hex);
    const sky = placeInGameSky(raw, place, now);
    return {
      id: raw.hex,
      tailNumber: raw.registration || raw.hex.toUpperCase(),
      aircraftType: type.aircraftType,
      model: type.model,
      airline: flightName(raw),
      picture: { shape: type.shape, color: colors.color, bodyColor: colors.bodyColor },
      stars: type.stars,
      position: sky.position,
      velocity: sky.velocity,
      facing: sky.facing,   // which way the nose points
      displayScale: sky.shrink * CONFIG.liveSizeBoost,
      source: "live",
      trueDistance: sky.trueDistance,   // meters away in real life
      // Real details for the info panel.
      live: {
        hex: raw.hex,
        callsign: raw.callsign,
        typeCode: raw.type,
        altitudeFt: raw.altitudeFt,
        speedKnots: raw.speedKnots,
      },
      caughtAt: null,
      timesCaught: 0,
    };
  }

  // Airline flights have a flight number like "UAL1437". Private planes use their registration.
  function flightName(raw) {
    if (!raw.callsign || raw.callsign === raw.registration) return "Private flight";
    return "Flight " + raw.callsign;
  }

  // Keep the closest planes that are above the horizon. Too many planes slow the headset down.
  function pickVisiblePlanes(gamePlanes) {
    return gamePlanes
      .filter((plane) => plane.position.y > 0)
      .sort((a, b) => a.trueDistance - b.trueDistance)
      .slice(0, CONFIG.maxLivePlanes);
  }

  function subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  // Text explaining what is wrong with the passcode, or "" if nothing is.
  function passcodeProblem() {
    if (!Passcode.get()) return "Enter your passcode (Change location) to see real planes.";
    if (passcodeRejected) return "Passcode not accepted. Check it under Change location.";
    return "";
  }

  function freshPlanes(now) {
    return feedPlanes.filter((plane) => (now - plane.heardAt) / 1000 < OLDEST_DATA_SECONDS);
  }

  return {
    name: "live",

    async getPlanes() {
      const place = PlayerLocation.get();
      if (!place) {
        status = "No location saved. Showing pretend planes.";
        return SimPlaneSource.getPlanes();
      }
      const problem = passcodeProblem();
      if (problem) {
        status = problem;   // no passcode, or a wrong one: no planes at all
        return [];
      }
      try {
        await askProxyIfDue(place);
      } catch (error) {
        console.warn("Real planes are not available:", error.message);
        feedPlanes = [];
      }
      if (passcodeRejected) return [];   // the proxy just said no
      const now = Date.now();
      const planes = pickVisiblePlanes(freshPlanes(now).map((raw) => toGamePlane(raw, place, now)));
      if (planes.length === 0) {
        status = "No real planes right now. Showing pretend planes.";
        return SimPlaneSource.getPlanes();
      }
      status = `Real planes in your sky: ${planes.length}`;
      return planes;
    },

    getStatus() {
      return status;
    },
  };
})();
