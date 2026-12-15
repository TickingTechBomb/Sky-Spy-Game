// ============================================================
// SKY SPY SETTINGS
// Change these numbers and colors to change how Sky Spy works.
// Save the file, then reload the page to see your change.
// ============================================================

const CONFIG = {
  // ---------- Pretend planes (when there is no location) ----------
  planeCount: 4,      // how many planes fly at the same time (try 3 to 5)
  minSpeed: 18,       // slowest plane speed, in meters per second
  maxSpeed: 35,       // fastest plane speed, in meters per second
  minHeight: 45,      // lowest a plane flies, in meters
  maxHeight: 130,     // highest a plane flies, in meters
  skyDistance: 380,   // planes appear and disappear this far away, in meters
  planeSize: 1.0,     // 1 = normal size, 2 = twice as big

  // ---------- Pointing and the info panel ----------
  snapDegrees: 4,        // the laser snaps to a plane this close to where you point
  panelDistance: 2.2,    // how far away the info panel floats, in meters

  // ---------- Binoculars (press Y on the left controller) ----------
  minZoom: 1,            // zoom when the binoculars open
  maxZoom: 40,           // strongest zoom
  zoomSpeed: 1.5,        // how fast the thumbstick zooms
  lensSteadiness: 1,     // bigger = steadier at high zoom, but slower to follow your head
  mouseAimSpeed: 0.003,  // computer only: how fast dragging turns the binoculars
  lensResolution: 1024,  // how sharp the lens view is (bigger = sharper but slower)

  // ---------- How common each pretend plane type is ----------
  // chance = how often pretend planes with this many stars show up, in percent
  rarity: {
    1: { name: "Common",    chance: 40 },
    2: { name: "Uncommon",  chance: 25 },
    3: { name: "Rare",      chance: 18 },
    4: { name: "Epic",      chance: 12 },
    5: { name: "Legendary", chance: 5 },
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
  //   icao:    the type codes real plane data uses for this plane (like "B738")
  planeTypes: [
    // 1 star
    { model: "Boeing 737-800",     aircraftType: "Airliner",     stars: 1, icao: ["B738"], shape: { length: 40, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Boeing 737 MAX",     aircraftType: "Airliner",     stars: 1, icao: ["B38M", "B39M", "B37M"], shape: { length: 40, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Boeing 737",         aircraftType: "Airliner",     stars: 1, icao: ["B737", "B739", "B736"], shape: { length: 36, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Airbus A320",        aircraftType: "Airliner",     stars: 1, icao: ["A320", "A20N"], shape: { length: 38, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Airbus A319",        aircraftType: "Airliner",     stars: 1, icao: ["A319", "A19N"], shape: { length: 34, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    // The real Cessna 172 is only 8 meters long. We made it bigger so you can see it.
    { model: "Cessna 172",         aircraftType: "Small plane",  stars: 1, icao: ["C172"], shape: { length: 16, wing: "high", sweep: 0, engines: 0, engineSpot: "wing", tail: "normal", extra: "prop" } },
    // 2 stars
    { model: "Embraer E175",       aircraftType: "Regional jet", stars: 2, icao: ["E75L", "E75S", "E170"], shape: { length: 32, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Bombardier CRJ900",  aircraftType: "Regional jet", stars: 2, icao: ["CRJ9", "CRJ7", "CRJ2"], shape: { length: 36, wing: "low", sweep: 25, engines: 2, engineSpot: "rear", tail: "T", extra: "" } },
    { model: "Airbus A321",        aircraftType: "Airliner",     stars: 2, icao: ["A21N", "A321"], shape: { length: 45, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Boeing 757",         aircraftType: "Airliner",     stars: 2, icao: ["B752", "B753"], shape: { length: 47, wing: "low", sweep: 25, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Dash 8 Q400",        aircraftType: "Propeller airliner", stars: 2, icao: ["DH8D", "DH8C", "AT76", "AT75"], shape: { length: 33, wing: "high", sweep: 0, engines: 2, engineSpot: "wing", tail: "T", extra: "" } },
    // 3 stars
    { model: "Boeing 787",         aircraftType: "Wide-body",    stars: 3, icao: ["B788", "B789", "B78X"], shape: { length: 57, wing: "low", sweep: 30, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Boeing 777",         aircraftType: "Wide-body",    stars: 3, icao: ["B772", "B773", "B77W", "B77L", "B779"], shape: { length: 70, wing: "low", sweep: 32, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Boeing 767",         aircraftType: "Wide-body",    stars: 3, icao: ["B762", "B763", "B764"], shape: { length: 55, wing: "low", sweep: 30, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "Airbus A350",        aircraftType: "Wide-body",    stars: 3, icao: ["A359", "A35K"], shape: { length: 66, wing: "low", sweep: 30, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    { model: "C-17",               aircraftType: "Military cargo", stars: 3, icao: ["C17"], shape: { length: 53, wing: "high", sweep: 25, engines: 4, engineSpot: "wing", tail: "T", extra: "" } },
    // 4 stars
    { model: "Boeing 747-8",       aircraftType: "Jumbo jet",    stars: 4, icao: ["B748"], shape: { length: 76, wing: "low", sweep: 35, engines: 4, engineSpot: "wing", tail: "normal", extra: "hump" } },
    { model: "Boeing 747-400",     aircraftType: "Jumbo jet",    stars: 4, icao: ["B744", "B742"], shape: { length: 71, wing: "low", sweep: 35, engines: 4, engineSpot: "wing", tail: "normal", extra: "hump" } },
    { model: "Airbus A380",        aircraftType: "Jumbo jet",    stars: 4, icao: ["A388"], shape: { length: 73, wing: "low", sweep: 33, engines: 4, engineSpot: "wing", tail: "normal", extra: "tall" } },
    { model: "MD-11",              aircraftType: "Wide-body cargo", stars: 4, icao: ["MD11"], shape: { length: 61, wing: "low", sweep: 35, engines: 2, engineSpot: "wing", tail: "normal", extra: "" } },
    // 5 stars
    { model: "Airbus Beluga XL",   aircraftType: "Super cargo",  stars: 5, icao: ["A337", "A3ST"], shape: { length: 63, wing: "low", sweep: 28, engines: 2, engineSpot: "wing", tail: "normal", extra: "bulge" } },
    { model: "Concorde",           aircraftType: "Supersonic (retired)", stars: 5, icao: ["CONC"], shape: { length: 62, wing: "delta", sweep: 0, engines: 4, engineSpot: "wing", tail: "none", extra: "pointy" } },
  ],

  // ---------- Real planes ----------
  // The plane proxy address (see worker/README.md), like
  // "https://sky-spy-planes.example.workers.dev/planes". Leave it empty for pretend planes only.
  liveDataUrl: "https://sky-spy-planes.planegame.workers.dev/planes",
  liveInfoUrl: "https://sky-spy-planes.planegame.workers.dev/info",   // route, make and model for one plane
  livePollSeconds: 30,  // how often to ask for real planes (the Worker shares each answer for 30 seconds)
  stalePlaneSeconds: 45,  // a plane not heard from for this long fades: its spot is a guess
  oldestPlaneSeconds: 90, // and disappears after this long
  blendSeconds: 2,        // a plane glides to its corrected spot over about this long
  jumpDegrees: 10,        // ...unless it is this far off; then it jumps straight there
  skyDomeRadius: 350,   // real planes farther than this are shown at this distance, shrunk to match
  liveSizeBoost: 3,     // real planes look tiny! 1 = true size, 3 = three times bigger
  unknownTypeStars: 2,   // stars for real plane types that are not in the list above
  maxPlanes: 100,       // show only the closest planes, to keep the headset smooth
  maxModels: 12,        // only the closest planes get a drawn model (for the binoculars)

  // ---------- Mock sky (see js/planes-mock.js) ----------
  mockPlaneCount: 80,   // made-up planes when there is no real data, or with ?mock in the address

  // ---------- Paths and labels (see js/sky-paths.js and js/sky-view.js) ----------
  nearbyMiles: 15,      // "Nearby" paths show for planes closer than this

  // ---------- Sky dome and Reality to Sky (see js/sky-dome.js) ----------
  domeRadius: 450,          // meters. Must be bigger than skyDomeRadius so planes sit inside it
  nightSkyColor: "#071533", // the dark blue of the night sky
  gridColor: "#7fd3ff",     // compass lines and letters
  xraySkyLevel: 0.55,       // how much sky the "X-ray" setting shows (0 = room, 1 = night)
  skyFadeSpeed: 0.6,        // how fast the thumbstick fades the sky (share per second)
  starCount: 700,           // pretend stars at night
  showFrameRate: true,      // show frames per second above the left controller (for testing)

  // ---------- Advanced ----------
  syncSeconds: 1,     // how often the game asks the plane source for planes
};
