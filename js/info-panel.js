// ============================================================
// INFO PANEL: a card that floats near a plane you picked and shows
// its airline, make and model, height, speed and route.
// A thin line runs from the card up to the plane, and it follows the
// plane across the sky.
//
// Real planes: the route and the make and model come from our plane
// proxy (worker/), which asks adsbdb.com. The route is a best guess
// from the flight number.
// ============================================================

const PANEL_PIXELS_WIDE = 640;
const PANEL_PIXELS_TALL = 460;
const PANEL_WIDTH = 0.64;              // meters
const PANEL_HEIGHT = PANEL_WIDTH * PANEL_PIXELS_TALL / PANEL_PIXELS_WIDE;
const PANEL_DROP = 0.42;               // meters below your line of sight to the plane
const PANEL_FOLLOW = 0.15;             // how quickly the panel glides to its new spot (0 to 1)
const PANEL_COLOR = "rgba(16, 36, 58, 0.93)";
const PANEL_TEXT = "#ffffff";
const PANEL_SOFT_TEXT = "#a9c3dd";
const PANEL_ACCENT = AIMED_COLOR;     // the same green as an aimed ring
const METERS_TO_FEET = 3.28084;
const METERS_PER_SECOND_TO_MPH = 2.23694;
const KNOTS_TO_MPH = 1.15078;

const infoLookups = new Map();         // answers we already have, so we ask only once per plane

// Ask the plane proxy about one real plane. Gives back null if it cannot.
async function lookUpPlaneInfo(live) {
  const key = live.hex + "|" + live.callsign;
  if (infoLookups.has(key)) return infoLookups.get(key);
  const url = `${CONFIG.liveInfoUrl}?hex=${encodeURIComponent(live.hex)}&callsign=${encodeURIComponent(live.callsign)}`;
  try {
    const answer = await fetch(url, { headers: passcodeHeaders() });
    if (!answer.ok) throw new Error("The plane proxy said " + answer.status);
    const info = await answer.json();
    infoLookups.set(key, info);
    return info;
  } catch (error) {
    console.warn("Could not look up plane details:", error.message);
    return null;
  }
}

AFRAME.registerComponent("info-panel", {
  init() {
    this.planeEl = null;
    this.info = null;
    this.drawnKey = "";
    this.justShown = false;            // true until the card jumps to its first spot
    this.headPosition = new THREE.Vector3();
    this.planePosition = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.makeCard();
    this.makeLeaderLine();
    this.el.sceneEl.addEventListener("plane-picked", (event) => this.show(event.detail.planeEl, event.detail.handEl));
    this.el.sceneEl.addEventListener("info-close", () => this.hide());
    this.el.sceneEl.addEventListener("plane-gone", (event) => {
      if (event.detail.planeEl === this.planeEl) this.hide();
    });
  },

  // ---------- Setting up ----------

  makeCard() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = PANEL_PIXELS_WIDE;
    this.canvas.height = PANEL_PIXELS_TALL;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_WIDTH, PANEL_HEIGHT), onTopMaterial({ map: this.texture }));
    this.card.renderOrder = 950;
    this.card.layers.set(MARKER_LAYER);   // the binocular camera does not film it
    this.card.visible = false;
    this.el.sceneEl.object3D.add(this.card);
  },

  // The line from the top of the card to the plane's ring.
  makeLeaderLine() {
    const shape = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.line = new THREE.Line(shape, onTopMaterial({ color: PANEL_ACCENT }, THREE.LineBasicMaterial));
    this.line.renderOrder = 950;
    this.line.frustumCulled = false;
    this.line.layers.set(MARKER_LAYER);
    this.line.visible = false;
    this.el.sceneEl.object3D.add(this.line);
  },

  // ---------- Showing and hiding ----------

  async show(planeEl, handEl) {
    this.planeEl = planeEl;
    this.info = null;
    this.drawnKey = "";
    this.justShown = true;
    this.el.sceneEl.camera.layers.enable(MARKER_LAYER);
    this.card.visible = this.line.visible = true;
    Effects.playPick();
    Effects.vibrate(handEl, 0.5, 60);
    const live = planeEl.planeData.live;
    if (!live) return;   // pretend planes have no real details to look up
    const info = await lookUpPlaneInfo(live);
    if (this.planeEl === planeEl) this.info = info || { failed: true };   // still the same plane?
  },

  hide() {
    if (!this.planeEl) return;
    this.planeEl = null;
    this.card.visible = this.line.visible = false;
    Effects.playClose();
  },

  // ---------- Every frame ----------

  tick() {
    if (!this.planeEl) return;
    this.el.sceneEl.camera.getWorldPosition(this.headPosition);
    this.planeEl.object3D.getWorldPosition(this.planePosition);
    this.moveCard();
    this.drawLeaderLine();
    this.redrawIfChanged();
  },

  // Float the card a little below the line from your eyes to the plane, facing you.
  moveCard() {
    const towardPlane = this.planePosition.clone().sub(this.headPosition).normalize();
    this.target.copy(this.headPosition).addScaledVector(towardPlane, CONFIG.panelDistance);
    this.target.y -= PANEL_DROP;
    if (this.justShown) this.card.position.copy(this.target);
    else this.card.position.lerp(this.target, PANEL_FOLLOW);
    this.justShown = false;
    this.card.lookAt(this.headPosition);
  },

  // From the little arrow on top of the card to the bottom of the plane's ring.
  drawLeaderLine() {
    const cardTop = new THREE.Vector3(0, PANEL_HEIGHT / 2, 0).applyMatrix4(this.card.matrixWorld);
    const flyer = this.planeEl.components["flying-plane"];
    const ringRadius = flyer ? flyer.markerSize() / 2 : 0;
    const ringBottom = this.planePosition.clone();
    ringBottom.y -= ringRadius;
    this.line.geometry.setFromPoints([cardTop, ringBottom]);
  },

  redrawIfChanged() {
    const details = describePlane(this.planeEl.planeData, this.info);
    const key = JSON.stringify(details);
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    paintInfoPanel(this.canvas.getContext("2d"), details, this.planeEl.planeData.picture);
    this.texture.needsUpdate = true;
  },
});

// A material that always draws on top, so trees never hide the card or the line.
function onTopMaterial(options, MaterialType) {
  const Maker = MaterialType || THREE.MeshBasicMaterial;
  return new Maker({ ...options, transparent: true, depthTest: false, depthWrite: false, fog: false });
}

// ---------- What the panel says ----------

// Gather the words for the panel from the plane and, for real planes, the lookup.
function describePlane(plane, info) {
  const route = info && info.route;
  const aircraft = info && info.aircraft;
  return {
    airline: (route && route.airline) || plane.airline,
    flight: flightLabel(plane),
    model: aircraftName(aircraft) || plane.model,
    registration: plane.tailNumber + staleText(plane),
    altitude: Math.round(planeAltitudeFeet(plane)).toLocaleString("en-US") + " ft",
    speed: Math.round(planeSpeedMph(plane)).toLocaleString("en-US") + " mph",
    route: routeText(plane, info),
  };
}

// Old data says so, with its age.
function staleText(plane) {
  if (!(plane.dataAgeSeconds > CONFIG.stalePlaneSeconds)) return "";
  return `   (last heard ${Math.round(plane.dataAgeSeconds)} s ago)`;
}

function aircraftName(aircraft) {
  if (!aircraft || !aircraft.type) return "";
  return `${aircraft.manufacturer} ${aircraft.type}`.trim();
}

// Real and mock planes carry their facts in "traffic". Old pretend planes do not.
function flightLabel(plane) {
  if (!plane.traffic) return "Pretend plane";
  return plane.live ? plane.traffic.callsign : plane.traffic.callsign + " (mock)";
}

function planeAltitudeFeet(plane) {
  if (plane.traffic) return plane.traffic.altitudeFt;
  return plane.position.y * METERS_TO_FEET;
}

function planeSpeedMph(plane) {
  if (plane.traffic) return plane.traffic.speedKnots * KNOTS_TO_MPH;
  const v = plane.velocity;
  return Math.hypot(v.x, v.y, v.z) * METERS_PER_SECOND_TO_MPH;
}

function routeText(plane, info) {
  if (!plane.live) return mockRouteText(plane);
  if (!info) return "Looking up the route...";
  const route = info.route;
  if (!route || !route.from || !route.to) return "Route not known";
  return `${airportText(route.from)}  →  ${airportText(route.to)}`;
}

function mockRouteText(plane) {
  const facts = plane.traffic;
  if (!facts || !facts.destination) return "Made-up flight";
  return `${facts.origin}  →  ${facts.destination}  (made up)`;
}

function airportText(airport) {
  return airport.city ? `${airport.code} ${airport.city}` : airport.code;
}

// ---------- Drawing the panel ----------

function paintInfoPanel(ctx, details, picture) {
  const w = PANEL_PIXELS_WIDE, h = PANEL_PIXELS_TALL;
  ctx.clearRect(0, 0, w, h);
  drawRoundedBox(ctx, 0, 24, w, h - 24, 28, PANEL_COLOR);
  paintArrowTab(ctx, w);
  paintPanelHeader(ctx, details, w);
  drawPictureBox(ctx, picture, 24, 118, 250, 150);
  paintPanelFacts(ctx, details);
  paintPanelRoute(ctx, details, w, h);
}

// The little arrow on top of the card, where the line to the plane starts.
function paintArrowTab(ctx, w) {
  ctx.fillStyle = PANEL_ACCENT;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 22, 26);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 + 22, 26);
  ctx.fill();
}

function paintPanelHeader(ctx, details, w) {
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_TEXT;
  fitText(ctx, details.airline, w - 230, 38, "bold");
  ctx.fillText(details.airline, 24, 82);
  ctx.textAlign = "right";
  ctx.fillStyle = PANEL_ACCENT;
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(details.flight, w - 24, 82);
}

function paintPanelFacts(ctx, details) {
  const left = 296, maxWidth = 320;
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_TEXT;
  fitText(ctx, details.model, maxWidth, 30, "bold");
  ctx.fillText(details.model, left, 140);
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "22px system-ui, sans-serif";
  ctx.fillText(details.registration, left, 172);
  paintFact(ctx, "HEIGHT", details.altitude, left, 214);
  paintFact(ctx, "SPEED", details.speed, left, 262);
}

// A small label with a big number next to it.
function paintFact(ctx, label, value, x, y) {
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = PANEL_TEXT;
  ctx.font = "bold 32px system-ui, sans-serif";
  ctx.fillText(value, x + 90, y + 4);
}

function paintPanelRoute(ctx, details, w, h) {
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillText("ROUTE (BEST GUESS)", 24, 318);
  ctx.fillStyle = PANEL_TEXT;
  fitText(ctx, details.route, w - 48, 32, "bold");
  ctx.fillText(details.route, 24, 360);
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Picture: our drawing of this type.  Data: adsb.lol (ODbL), adsbdb.com", 24, h - 26);
}
