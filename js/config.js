// ============================================================
// SKY SPY SETTINGS
// Change these numbers and colors to change the game.
// Save the file, then reload the page to see your change.
// ============================================================

const CONFIG = {
  // ---------- Planes in the sky ----------
  planeCount: 4,      // how many planes fly at the same time (try 3 to 5)
  minSpeed: 18,       // slowest plane speed, in meters per second
  maxSpeed: 35,       // fastest plane speed, in meters per second
  minHeight: 45,      // lowest a plane flies, in meters
  maxHeight: 130,     // highest a plane flies, in meters
  skyDistance: 380,   // planes appear and disappear this far away, in meters
  planeSize: 1.0,     // 1 = normal size, 2 = twice as big

  // ---------- Binoculars ----------
  binocularReach: 0.28,  // how close (in meters) both controllers must be to your head
  binocularAim: 0.3,     // how straight ahead the controllers must point (0 = any way, 1 = exactly)
  minZoom: 1,            // zoom when the binoculars open
  maxZoom: 40,           // strongest zoom
  zoomSpeed: 1.5,        // how fast the thumbstick zooms
  lensSteadiness: 1,     // bigger = steadier at high zoom, but slower to follow your head
  mouseAimSpeed: 0.003,  // computer only: how fast dragging turns the binoculars
  lensResolution: 1024,  // how sharp the lens view is (bigger = sharper but slower)

  // ---------- Photos ----------
  frameSize: 0.5,        // size of the framing box compared to the lens (0.5 = half)
  minFill: 0.35,         // the plane must fill at least this much of the box (zoom in!)
  goodFraming: 0.70,     // this much of the plane must be inside the box (0.7 = 70%)

  // ---------- Cards ----------
  cardSeconds: 5,     // how long a new card floats in front of you

  // ---------- Rarity ----------
  // chance = how often this star level shows up, in percent
  // points = points for catching it the first time
  rarity: {
    1: { name: "Common",    chance: 40, points: 10,  color: "#6f8296" },
    2: { name: "Uncommon",  chance: 25, points: 25,  color: "#3f9b4f" },
    3: { name: "Rare",      chance: 18, points: 50,  color: "#2f6fd6" },
    4: { name: "Epic",      chance: 12, points: 100, color: "#8b46d1" },
    5: { name: "Legendary", chance: 5,  points: 250, color: "#e0a019" },
  },

  // ---------- Made-up airlines ----------
  // color = tail and engine color, bodyColor = main body color
  airlines: [
    { name: "Lake Michigan Air", color: "#1f6fd1", bodyColor: "#ffffff" },
    { name: "Blue Sky Cargo",    color: "#f08a24", bodyColor: "#e8eef3" },
    { name: "Pine Tree Express", color: "#2f8f4e", bodyColor: "#fbfbf5" },
  ],

  // ---------- Plane types ----------
  // The "shape" tells the game how to build the plane out of blocks:
  //   length:  how long the plane is, in meters
  //   wing:    "low", "high" or "delta" (a big triangle wing)
  //   sweep:   how far the wings lean back, in degrees
  //   engines: 0, 2 or 4
  //   engineSpot: "wing" (under the wings) or "rear" (on the back of the body)
  //   tail:    "normal", "T" (tail wing on top of the fin) or "none"
  //   extra:   "" (nothing), "hump" (747), "tall" (A380 double deck),
  //            "bulge" (Beluga), "prop" (propeller) or "pointy" (Concorde nose)
  planeTypes: [
    // 1 star
    { model: "Boeing 737-800",     aircraftType: "Airliner",     stars: 1, shape: { length: 40, wing: "low",   sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Airbus A320",        aircraftType: "Airliner",     stars: 1, shape: { length: 38, wing: "low",   sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    // The real Cessna 172 is only 8 meters long. We made it bigger so you can see it.
    { model: "Cessna 172",         aircraftType: "Small plane",  stars: 1, shape: { length: 16, wing: "high",  sweep: 0,  engines: 0, engineSpot: "wing", tail: "normal", extra: "prop" } },
    // 2 stars
    { model: "Embraer E175",       aircraftType: "Regional jet", stars: 2, shape: { length: 32, wing: "low",   sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Bombardier CRJ900",  aircraftType: "Regional jet", stars: 2, shape: { length: 36, wing: "low",   sweep: 25, engines: 2, engineSpot: "rear", tail: "T",      extra: "" } },
    { model: "Airbus A321neo",     aircraftType: "Airliner",     stars: 2, shape: { length: 45, wing: "low",   sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    // 3 stars
    { model: "Boeing 787",         aircraftType: "Wide-body",    stars: 3, shape: { length: 57, wing: "low",   sweep: 30, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Airbus A350",        aircraftType: "Wide-body",    stars: 3, shape: { length: 66, wing: "low",   sweep: 30, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "C-17",               aircraftType: "Military cargo", stars: 3, shape: { length: 53, wing: "high", sweep: 25, engines: 4, engineSpot: "wing", tail: "T",     extra: "" } },
    // 4 stars
    { model: "Boeing 747-8",       aircraftType: "Jumbo jet",    stars: 4, shape: { length: 76, wing: "low",   sweep: 35, engines: 4, engineSpot: "wing", tail: "normal", extra: "hump" } },
    { model: "Airbus A380",        aircraftType: "Jumbo jet",    stars: 4, shape: { length: 73, wing: "low",   sweep: 33, engines: 4, engineSpot: "wing", tail: "normal", extra: "tall" } },
    // 5 stars
    { model: "Airbus Beluga XL",   aircraftType: "Super cargo",  stars: 5, shape: { length: 63, wing: "low",   sweep: 28, engines: 2, engineSpot: "wing", tail: "normal", extra: "bulge" } },
    { model: "Concorde",           aircraftType: "Supersonic (retired)", stars: 5, shape: { length: 62, wing: "delta", sweep: 0, engines: 4, engineSpot: "wing", tail: "none", extra: "pointy" } },
  ],

  // ---------- Advanced ----------
  syncSeconds: 1,     // how often the game asks the plane source for planes
};
