// ============================================================
// MOCK PLANE SOURCE: a busy pretend sky for testing.
// It makes reports that look like real ones (latitude, longitude,
// altitude, speed, track, climb), so they go through the same
// sky-traffic.js code as real planes.
//
// Planes fly straight. Some climb out of or descend into a pretend
// airport near you. Planes that fly too far away are replaced.
//
// It centers on your saved location, or on Chicago O'Hare (a public
// airport) when no location is saved.
// Add ?mock to the address to see mock planes even with real data set up.
// ============================================================

const MOCK_CENTER = { lat: 41.9786, lon: -87.9048, groundMeters: 200 };   // O'Hare, a public airport
const MOCK_RADIUS_METERS = 40000;     // planes start within this distance
const MOCK_LEAVE_METERS = 46000;      // and are replaced past this distance
const MOCK_STEP_SECONDS = 10;         // like a feed: a new report every 10 seconds
const METERS_PER_DEGREE_LAT = 111320;
const MOCK_AIRPORTS = ["ATL", "DFW", "DEN", "LAX", "JFK", "SEA", "MSP", "DTW", "BOS", "PHX", "CLT", "MCO", "SFO", "LHR", "FRA", "NRT"];

// Kinds of plane, how common they are, and how they fly.
const MOCK_FLEET = [
  { category: "A5", types: ["B789", "B77W", "A359", "B744"], share: 12, altitudeFt: [28000, 41000], knots: [440, 510], airline: true },
  { category: "A3", types: ["B738", "A320", "A21N", "B38M", "A319"], share: 40, altitudeFt: [9000, 39000], knots: [280, 470], airline: true },
  { category: "A2", types: ["E75L", "CRJ9", "CRJ7"], share: 18, altitudeFt: [8000, 35000], knots: [260, 440], airline: true },
  { category: "A2", types: ["DH8D", "AT76"], share: 8, altitudeFt: [4000, 25000], knots: [180, 300], airline: true },
  { category: "A1", types: ["C172", "PA28", "SR22"], share: 15, altitudeFt: [1500, 9000], knots: [90, 160], airline: false },
  { category: "A7", types: ["EC35", "R44"], share: 5, altitudeFt: [600, 2500], knots: [60, 130], airline: false },
];

const MockPlaneSource = (function () {
  let reports = [];
  let lastStep = 0;
  let planeCounter = 0;

  function between(low, high) {
    return low + Math.random() * (high - low);
  }

  function pickOne(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function pickKind() {
    const total = MOCK_FLEET.reduce((sum, kind) => sum + kind.share, 0);
    let roll = Math.random() * total;
    for (const kind of MOCK_FLEET) {
      roll -= kind.share;
      if (roll <= 0) return kind;
    }
    return MOCK_FLEET[0];
  }

  function center() {
    return PlayerLocation.get() || MOCK_CENTER;
  }

  // A spot "east" and "north" meters from the center, as latitude and longitude.
  function offsetToLatLon(east, north) {
    const middle = center();
    const lat = middle.lat + north / METERS_PER_DEGREE_LAT;
    const lon = middle.lon + east / (METERS_PER_DEGREE_LAT * Math.cos(toRadians(middle.lat)));
    return { lat, lon };
  }

  // Meters east and north of the center, the other way round.
  function latLonToOffset(lat, lon) {
    const middle = center();
    return {
      east: (lon - middle.lon) * METERS_PER_DEGREE_LAT * Math.cos(toRadians(middle.lat)),
      north: (lat - middle.lat) * METERS_PER_DEGREE_LAT,
    };
  }

  // Callsigns are clearly made up: MCK for airlines, MOCK for small planes.
  function makeCallsign(kind) {
    planeCounter += 1;
    return (kind.airline ? "MCK" : "MOCK") + (100 + planeCounter);
  }

  // Where a new plane starts. firstSky: anywhere around. Later: near the edge, flying inward.
  function startingSpot(firstSky) {
    const angle = Math.random() * Math.PI * 2;
    const distance = firstSky ? MOCK_RADIUS_METERS * Math.sqrt(Math.random()) : MOCK_RADIUS_METERS;
    const east = Math.sin(angle) * distance, north = Math.cos(angle) * distance;
    const inward = (toDegrees(angle) + 180 + between(-50, 50) + 360) % 360;
    return { east, north, track: firstSky ? Math.random() * 360 : inward };
  }

  // Half of the airliners close to the airport are climbing out or coming in to land.
  function climbFor(kind, distance) {
    if (!kind.airline || distance > 20000 || Math.random() > 0.5) return { climb: 0, altitude: null };
    const climbing = Math.random() < 0.5;
    const altitude = 1500 + distance * 0.35;   // lower when closer to the airport
    return { climb: climbing ? between(1200, 2500) : -between(700, 1100), altitude };
  }

  function makeReport(firstSky, now) {
    const kind = pickKind();
    const spot = startingSpot(firstSky);
    const where = offsetToLatLon(spot.east, spot.north);
    const airport = climbFor(kind, Math.hypot(spot.east, spot.north));
    const callsign = makeCallsign(kind);
    return {
      hex: "mock-" + planeCounter,
      callsign: callsign,
      registration: kind.airline ? "" : callsign,
      type: pickOne(kind.types),
      category: kind.category,
      lat: where.lat,
      lon: where.lon,
      altitudeFt: Math.round(airport.altitude || between(...kind.altitudeFt)),
      speedKnots: Math.round(between(...kind.knots)),
      trackDegrees: spot.track,
      climbFtPerMin: Math.round(airport.climb),
      origin: kind.airline ? pickOne(MOCK_AIRPORTS) : "",
      destination: kind.airline ? pickOne(MOCK_AIRPORTS) : "",
      heardAt: now,
    };
  }

  // Move a report forward in time, like a new message from the plane.
  function advance(report, now) {
    const seconds = (now - report.heardAt) / 1000;
    const move = movementToEastNorthUp(report.speedKnots, report.trackDegrees, 0);
    const offset = latLonToOffset(report.lat, report.lon);
    const where = offsetToLatLon(offset.east + move.east * seconds, offset.north + move.north * seconds);
    const altitudeFt = report.altitudeFt + report.climbFtPerMin * seconds / 60;
    return { ...report, lat: where.lat, lon: where.lon, altitudeFt: Math.max(0, altitudeFt), heardAt: now };
  }

  // Gone too far, or landed.
  function stillAround(report) {
    const offset = latLonToOffset(report.lat, report.lon);
    return Math.hypot(offset.east, offset.north) < MOCK_LEAVE_METERS && report.altitudeFt > 200;
  }

  // Pretend the plane flew straight for the last few minutes, so trails show at once.
  function rememberMadeUpPast(report) {
    for (let back = HISTORY_SECONDS - 10; back > 0; back -= MOCK_STEP_SECONDS) {
      TrackHistory.remember(advance(report, report.heardAt - back * 1000));   // moving to an earlier time goes backward
    }
  }

  function addPlane(firstSky, now) {
    const report = makeReport(firstSky, now);
    rememberMadeUpPast(report);
    TrackHistory.remember(report);
    reports.push(report);
  }

  // Every few seconds: move every plane, drop the ones that left, add new ones.
  function stepIfDue(now) {
    if (now - lastStep < MOCK_STEP_SECONDS * 1000) return;
    const firstSky = lastStep === 0;
    lastStep = now;
    reports = reports.map((report) => advance(report, now)).filter(stillAround);
    reports.forEach((report) => TrackHistory.remember(report));
    while (reports.length < CONFIG.mockPlaneCount) addPlane(firstSky, now);
  }

  return {
    name: "mock",

    async getPlanes() {
      const now = Date.now();
      stepIfDue(now);
      return reportsToGamePlanes(reports, center(), now, false);
    },

    getStatus() {
      return `Mock planes: ${reports.length} (made up, for testing)`;
    },
  };
})();
