// ============================================================
// SKY DOME: a big ball of sky around you, with compass lines.
// - Bold lines run north-south and east-west over your head.
// - Thin lines every 15 degrees, and rings 15, 30, 45 and 60 degrees up.
// - Letters N, NE, E ... sit just above the horizon.
// The whole dome turns with the north setting.
//
// The "sky level" fades from 0 (you see the real room, passthrough)
// to 1 (a dark night sky with stars). In between is the "X-ray" look.
// ============================================================

const SKY_LEVEL_KEY = "skySpy.skyLevel";
const BOLD_LINE_RADIUS = 1.2;      // meters thick, at the dome's distance
const LABEL_ELEVATION = 4;         // degrees above the horizon for the letters
const FINE_LINE_STEP = 15;         // degrees between the thin lines
const ELEVATION_RINGS = [15, 30, 45, 60];
const COMPASS_LETTERS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const AIRFIELD_HIDE_LEVEL = 0.5;   // on a computer, the airfield hides above this sky level

// The saved sky level, kept on this device.
const SkyLevel = {
  // 0 (passthrough) until a level is saved. readNumber lives in location.js.
  get() {
    const saved = readNumber(SKY_LEVEL_KEY);
    return saved === null ? 0 : clampLevel(saved);
  },

  save(level) {
    try {
      localStorage.setItem(SKY_LEVEL_KEY, String(level));
    } catch (error) {
      console.warn("Could not save the sky level:", error);
    }
  },
};

function clampLevel(level) {
  return Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;
}

// A spot on the dome. compass: 0 = north, 90 = east. elevation: 0 = horizon, 90 = straight up.
// Inside the dome, north is -z and east is +x (before the north setting turns it).
function domePoint(radius, compass, elevation) {
  const a = toRadians(compass), e = toRadians(elevation);
  return new THREE.Vector3(
    radius * Math.cos(e) * Math.sin(a),
    radius * Math.sin(e),
    -radius * Math.cos(e) * Math.cos(a));
}

// Points along a line from the horizon up to (but not past) the top.
function meridianPoints(radius, compass, topElevation) {
  const points = [];
  for (let e = 0; e <= topElevation; e += 3) points.push(domePoint(radius, compass, e));
  return points;
}

// Points around a ring at one height above the horizon.
function ringPoints(radius, elevation) {
  const points = [];
  for (let a = 0; a <= 360; a += 3) points.push(domePoint(radius, a, elevation));
  return points;
}

// Turn a list of points into pairs, which is how LineSegments draws.
function toSegments(points) {
  const pairs = [];
  for (let i = 1; i < points.length; i++) pairs.push(points[i - 1], points[i]);
  return pairs;
}

function skyMaterial(options) {
  return new THREE.MeshBasicMaterial({ ...options, transparent: true, depthWrite: false, fog: false });
}

// A word painted on a small canvas, shown as a sprite that always faces you.
function makeLabelSprite(text, color, heightMeters) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = "bold 96px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 14;                      // a dark edge, so letters show on a bright window too
  ctx.strokeStyle = "rgba(0, 20, 50, 0.85)";
  ctx.strokeText(text, 128, 68);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false }));
  sprite.scale.set(heightMeters * 2, heightMeters, 1);
  return sprite;
}

AFRAME.registerComponent("sky-dome", {
  init() {
    this.radius = CONFIG.domeRadius;
    this.calibrating = false;
    this.level = SkyLevel.get();
    this.turner = new THREE.Group();   // everything that turns with north
    this.el.object3D.add(this.turner);
    this.makeShell();
    this.makeStars();
    this.makeGrid();
    this.makeLetters();
    this.listen();
    this.showNorth(PlayerLocation.northTurn());
    this.setLevel(this.level);
  },

  listen() {
    const scene = this.el.sceneEl;
    scene.addEventListener("north-changed", () => this.showNorth(PlayerLocation.northTurn()));
    scene.addEventListener("loaded", () => this.refreshLook());   // fog is ready by now
    scene.addEventListener("enter-vr", () => this.refreshLook());
    scene.addEventListener("exit-vr", () => setTimeout(() => this.refreshLook()));   // after A-Frame clears "ar-mode"
  },

  // ---------- Building the dome ----------

  // The inside of a big ball. Clear in passthrough, dark blue at night.
  makeShell() {
    const ball = new THREE.SphereGeometry(this.radius, 48, 24);
    this.shell = new THREE.Mesh(ball, skyMaterial({ color: CONFIG.nightSkyColor, side: THREE.BackSide }));
    this.shell.renderOrder = -3;   // draw the sky before everything in it
    this.el.object3D.add(this.shell);
  },

  // Pretend stars, only on the top half. Not their real places (that comes later).
  makeStars() {
    const random = makeSeededRandom(42);
    const spots = [];
    for (let i = 0; i < CONFIG.starCount; i++) {
      const elevation = toDegrees(Math.asin(random()));   // spread evenly over the top half
      spots.push(domePoint(this.radius * 0.98, random() * 360, elevation));
    }
    const shape = new THREE.BufferGeometry().setFromPoints(spots);
    const material = new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, transparent: true, depthWrite: false, fog: false });
    this.stars = new THREE.Points(shape, material);
    this.stars.renderOrder = -2;
    this.turner.add(this.stars);
  },

  makeGrid() {
    this.boldMaterial = skyMaterial({ color: CONFIG.gridColor });
    this.fineMaterial = new THREE.LineBasicMaterial({ color: CONFIG.gridColor, transparent: true, depthWrite: false, fog: false });
    this.addBoldArc(0);     // north, over the top, to south
    this.addBoldArc(90);    // east, over the top, to west
    this.addBoldTube(ringPoints(this.radius, 0));   // the horizon
    this.addFineLines();
  },

  // A thick arc from one side of the horizon, over your head, to the other side.
  addBoldArc(compass) {
    const points = meridianPoints(this.radius, compass, 90);
    const otherSide = meridianPoints(this.radius, compass + 180, 87).reverse();
    this.addBoldTube(points.concat(otherSide));
  },

  addBoldTube(points) {
    const curve = new THREE.CatmullRomCurve3(points);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 2, BOLD_LINE_RADIUS, 5), this.boldMaterial);
    tube.renderOrder = -1;
    this.turner.add(tube);
  },

  // Thin lines: every 15 degrees around (except the bold ones), and the rings.
  addFineLines() {
    let pairs = [];
    for (let compass = 0; compass < 360; compass += FINE_LINE_STEP) {
      if (compass % 90 !== 0) pairs = pairs.concat(toSegments(meridianPoints(this.radius, compass, 75)));
    }
    for (const elevation of ELEVATION_RINGS) pairs = pairs.concat(toSegments(ringPoints(this.radius, elevation)));
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pairs), this.fineMaterial);
    lines.renderOrder = -1;
    this.turner.add(lines);
  },

  // N, NE, E ... just above the horizon. N is bigger and brighter.
  makeLetters() {
    this.letters = [];
    COMPASS_LETTERS.forEach((letter, i) => {
      const isNorth = letter === "N";
      const sprite = makeLabelSprite(letter, isNorth ? "#ffffff" : CONFIG.gridColor, isNorth ? 44 : 26);
      sprite.position.copy(domePoint(this.radius * 0.95, i * 45, LABEL_ELEVATION + (isNorth ? 3 : 0)));
      sprite.renderOrder = -1;
      this.turner.add(sprite);
      this.letters.push(sprite);
    });
  },

  // ---------- Changing the look ----------

  // Turn the compass lines so N points where the north setting says.
  showNorth(northTurn) {
    this.turner.rotation.y = toRadians(northTurn);
  },

  setLevel(level) {
    this.level = clampLevel(level);
    this.refreshLook();
  },

  setCalibrating(isOn) {
    this.calibrating = isOn;
    this.refreshLook();
  },

  // Fade the sky, stars, lines and the airfield to match the sky level.
  refreshLook() {
    const level = this.level;
    this.shell.material.opacity = level;
    this.shell.visible = level > 0.01;
    this.stars.material.opacity = Math.max(0, (level - 0.6) / 0.4);   // stars come out near full night
    const lineBoost = this.calibrating ? 1 : 0;
    this.boldMaterial.opacity = Math.max(lineBoost, 0.25 + 0.45 * level);
    this.fineMaterial.opacity = Math.max(lineBoost * 0.7, 0.1 + 0.3 * level);
    for (const letter of this.letters) letter.material.opacity = Math.max(lineBoost, 0.4 + 0.6 * level);
    this.showAirfield();
  },

  // The pretend airfield shows only on a computer or in VR, with a light sky.
  // In AR you see your real room instead. Fog is for the airfield only.
  showAirfield() {
    const scene = this.el.sceneEl;
    const airfield = document.querySelector("#airfield");
    if (scene.object3D.fog) this.savedFog = scene.object3D.fog;   // remember it, since we take it away below
    const show = !scene.is("ar-mode") && this.level < AIRFIELD_HIDE_LEVEL;
    if (airfield) airfield.object3D.visible = show;
    scene.object3D.fog = show ? this.savedFog : null;
  },
});
