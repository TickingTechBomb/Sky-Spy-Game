// ============================================================
// SIMULATED PLANE SOURCE
// The game gets its planes from a "plane source". This one makes up
// pretend planes. Later we can plug in a source that reads real planes,
// and the game code will not need to change.
//
// Every plane source has:
//   name            "sim" or "live"
//   getPlanes()     gives back a list of the planes flying right now
//   markCaught(id)  (optional) tells the source that a plane was caught
//
// Each plane in the list has these fields:
//   id, tailNumber, aircraftType, model, airline, picture, stars, points,
//   position {x, y, z}, velocity {x, y, z}, source, caughtAt, timesCaught
// The player stands at x = 0, z = 0. y is the height in meters.
// ============================================================

const SimPlaneSource = (function () {
  let flyingPlanes = [];   // the pretend planes in the sky right now
  let flightCounter = 0;   // counts flights so every plane gets its own id

  // Pick a star level using the chances in config.js.
  function pickStars() {
    const levels = [1, 2, 3, 4, 5];
    const totalChance = levels.reduce((sum, stars) => sum + CONFIG.rarity[stars].chance, 0);
    let roll = Math.random() * totalChance;
    for (const stars of levels) {
      roll -= CONFIG.rarity[stars].chance;
      if (roll <= 0) return stars;
    }
    return 1;
  }

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function randomBetween(low, high) {
    return low + Math.random() * (high - low);
  }

  // Each type and airline pair always gets the same made-up tail number,
  // so the same plane can show up again later (like SIM101).
  function makeTailNumber(type, airline) {
    const typeIndex = CONFIG.planeTypes.indexOf(type);
    const airlineIndex = CONFIG.airlines.indexOf(airline);
    return "SIM" + (101 + typeIndex * CONFIG.airlines.length + airlineIndex);
  }

  // A straight line across the sky: start on one side, end on the other side.
  function makeFlightPath() {
    const distance = CONFIG.skyDistance;
    const startAngle = Math.random() * Math.PI * 2;
    const endAngle = startAngle + Math.PI + randomBetween(-0.6, 0.6);
    const height = randomBetween(CONFIG.minHeight, CONFIG.maxHeight);
    const start = { x: Math.cos(startAngle) * distance, y: height, z: Math.sin(startAngle) * distance };
    const end = { x: Math.cos(endAngle) * distance, y: height, z: Math.sin(endAngle) * distance };
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    const speed = randomBetween(CONFIG.minSpeed, CONFIG.maxSpeed);
    const velocity = {
      x: (end.x - start.x) / length * speed,
      y: 0,
      z: (end.z - start.z) / length * speed,
    };
    return { start, velocity, flightSeconds: length / speed };
  }

  // Make one pretend plane. "headStart" puts it up to 80% of the way along
  // its path, so the sky is not empty when the game starts.
  function makePlane(headStart) {
    const stars = pickStars();
    const type = pickRandom(CONFIG.planeTypes.filter((t) => t.stars === stars));
    const airline = pickRandom(CONFIG.airlines);
    const tailNumber = makeTailNumber(type, airline);
    const path = makeFlightPath();
    flightCounter += 1;
    return {
      id: tailNumber + "-flight" + flightCounter,
      tailNumber: tailNumber,
      aircraftType: type.aircraftType,
      model: type.model,
      airline: airline.name,
      // "picture" holds what we need to draw our own picture of the plane
      picture: { shape: type.shape, color: airline.color, bodyColor: airline.bodyColor },
      stars: stars,
      points: CONFIG.rarity[stars].points,
      position: { ...path.start },
      velocity: path.velocity,
      source: "sim",
      caughtAt: null,
      timesCaught: 0,
      path: path,
      startTime: Date.now() - (headStart ? Math.random() * 0.8 * path.flightSeconds * 1000 : 0),
    };
  }

  // Work out where a plane is now, from where it started and how long it has flown.
  function secondsFlying(plane) {
    return (Date.now() - plane.startTime) / 1000;
  }

  function updatePosition(plane) {
    const seconds = secondsFlying(plane);
    plane.position = {
      x: plane.path.start.x + plane.velocity.x * seconds,
      y: plane.path.start.y,
      z: plane.path.start.z + plane.velocity.z * seconds,
    };
  }

  // Copy the fields the game needs, so the game cannot change our planes by mistake.
  function copyForGame(plane) {
    const { path, startTime, ...fields } = plane;
    return { ...fields, position: { ...plane.position }, velocity: { ...plane.velocity } };
  }

  return {
    name: "sim",

    async getPlanes() {
      const isFirstTime = flightCounter === 0;
      // Planes that crossed the whole sky fly away.
      flyingPlanes = flyingPlanes.filter((plane) => secondsFlying(plane) < plane.path.flightSeconds);
      // Add new planes until we have enough.
      while (flyingPlanes.length < CONFIG.planeCount) {
        flyingPlanes.push(makePlane(isFirstTime));
      }
      flyingPlanes.forEach(updatePosition);
      return flyingPlanes.map(copyForGame);
    },

    markCaught(id) {
      flyingPlanes = flyingPlanes.filter((plane) => plane.id !== id);
    },
  };
})();
