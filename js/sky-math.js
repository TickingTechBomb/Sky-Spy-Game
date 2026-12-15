// ============================================================
// SKY MATH: turns a real plane's latitude, longitude and altitude
// into a spot in our 3D sky.
//
// Step 1: latitude/longitude/height -> meters East, North and Up
//         from the player ("ENU"), using the shape of the Earth (WGS84).
// Step 2: East/North/Up -> game world. In A-Frame, x = east, y = up,
//         and north is -z (straight ahead when the game starts).
// Step 3: turn everything so the game's north matches real north
//         (the compass setting).
// ============================================================

const EARTH_RADIUS = 6378137;          // meters at the equator (WGS84)
const EARTH_SQUASH = 6.69437999014e-3; // how much the Earth is flattened (WGS84 "e squared")
const FEET_TO_METERS = 0.3048;
const KNOTS_TO_METERS_PER_SECOND = 0.514444;

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

// A place on Earth -> meters from the middle of the Earth ("ECEF").
function toEarthCenterMeters(latDegrees, lonDegrees, heightMeters) {
  const lat = toRadians(latDegrees), lon = toRadians(lonDegrees);
  const curve = EARTH_RADIUS / Math.sqrt(1 - EARTH_SQUASH * Math.sin(lat) ** 2);
  return {
    x: (curve + heightMeters) * Math.cos(lat) * Math.cos(lon),
    y: (curve + heightMeters) * Math.cos(lat) * Math.sin(lon),
    z: (curve * (1 - EARTH_SQUASH) + heightMeters) * Math.sin(lat),
  };
}

// How far east, north and up "there" is from "here", in meters.
// here and there look like { lat, lon, height }.
function toEastNorthUp(here, there) {
  const a = toEarthCenterMeters(here.lat, here.lon, here.height);
  const b = toEarthCenterMeters(there.lat, there.lon, there.height);
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const lat = toRadians(here.lat), lon = toRadians(here.lon);
  return {
    east: -Math.sin(lon) * dx + Math.cos(lon) * dy,
    north: -Math.sin(lat) * Math.cos(lon) * dx - Math.sin(lat) * Math.sin(lon) * dy + Math.cos(lat) * dz,
    up: Math.cos(lat) * Math.cos(lon) * dx + Math.cos(lat) * Math.sin(lon) * dy + Math.sin(lat) * dz,
  };
}

// How a plane is moving, in meters per second east, north and up.
function movementToEastNorthUp(speedKnots, trackDegrees, climbFeetPerMinute) {
  const speed = speedKnots * KNOTS_TO_METERS_PER_SECOND;
  const track = toRadians(trackDegrees);   // 0 = flying north, 90 = flying east
  return {
    east: speed * Math.sin(track),
    north: speed * Math.cos(track),
    up: climbFeetPerMinute * FEET_TO_METERS / 60,
  };
}

// East/North/Up -> game world, turned by the compass setting.
// northTurnDegrees is which way the player faced when they set north.
function toGameWorld(enu, northTurnDegrees) {
  const turn = toRadians(northTurnDegrees);
  const x = enu.east, z = -enu.north;
  return {
    x: x * Math.cos(turn) + z * Math.sin(turn),
    y: enu.up,
    z: -x * Math.sin(turn) + z * Math.cos(turn),
  };
}

// Keep an angle between -180 and 180 degrees, so turning never piles up.
function wrapDegrees(degrees) {
  return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

// Compass bearing of an east/north/up spot: 0 = north, 90 = east.
function compassBearing(enu) {
  return (toDegrees(Math.atan2(enu.east, enu.north)) + 360) % 360;
}

// Where a game-world spot looks, in compass-style degrees:
// 0 = straight ahead when the game starts (-z), 90 = to the right (+x).
// With a north setting, gameBearing = compassBearing - northTurn.
function gameBearing(world) {
  return (toDegrees(Math.atan2(world.x, -world.z)) + 360) % 360;
}

// Which way a direction points around the up axis, the way A-Frame turns
// things: 0 = straight ahead (-z), positive = turned left. This is the same
// kind of angle as the north setting.
function turnOfDirection(direction) {
  return toDegrees(Math.atan2(-direction.x, -direction.z));
}

function toDegrees(radians) {
  return radians * 180 / Math.PI;
}

// Real planes can be 40 km away. We keep each plane in its true direction,
// but bring far planes in to the sky dome and shrink them by the same amount,
// so they look the right size. Gives back { position, shrink }.
function placeOnSkyDome(world) {
  const distance = Math.hypot(world.x, world.y, world.z);
  const shrink = Math.min(1, CONFIG.skyDomeRadius / Math.max(distance, 1));
  return {
    position: { x: world.x * shrink, y: world.y * shrink, z: world.z * shrink },
    shrink: shrink,
  };
}

// The Quest was recentered: the room's "forward" turned under us.
// orientation: how the new forward is turned from the old one ({ x, y, z, w }).
// Gives back the north setting that keeps north pointing the same real way.
function northAfterRecenter(northTurn, orientation) {
  const { x, y, z, w } = orientation;
  const turnRadians = Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y));   // the turn around "up"
  return wrapDegrees(northTurn - toDegrees(turnRadians));
}
