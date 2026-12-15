// ============================================================
// SKY VIEW: what the sky shows. Saved on this device.
//
// Paths (right thumbstick press, or M on a keyboard):
//   Off, Selected (only the plane you picked), Nearby (planes within
//   CONFIG.nearbyMiles), All.
// Labels (right grip, or L): Minimal, Normal, Detailed.
// The settings panel (js/settings-panel.js) also sets these, plus the
// nearby distance and the units.
//
// It also picks which planes get labels, so they do not pile up:
// the picked plane first, then the closest planes, skipping any label
// that would sit too close to one already shown.
// ============================================================

const PATH_MODES = ["off", "selected", "nearby", "all"];
const LABEL_DENSITIES = ["minimal", "normal", "detailed"];
const UNIT_SYSTEMS = ["imperial", "metric"];
const NEARBY_MILES_CHOICES = ["5", "10", "15", "25"];
const PATH_MODE_KEY = "skySpy.pathMode";
const LABEL_DENSITY_KEY = "skySpy.labelDensity";
const UNITS_KEY = "skySpy.units";
const NEARBY_MILES_KEY = "skySpy.nearbyMiles";
const MAX_LABELS = { minimal: 10, normal: 15, detailed: 20 };
const LABEL_GAP_DEGREES = 7;   // two labels closer than this in the sky: show only one

const SkyView = {
  pathMode: readChoice(PATH_MODE_KEY, PATH_MODES, "nearby"),
  labelDensity: readChoice(LABEL_DENSITY_KEY, LABEL_DENSITIES, "normal"),
  units: readChoice(UNITS_KEY, UNIT_SYSTEMS, "imperial"),
  nearbyMiles: Number(readChoice(NEARBY_MILES_KEY, NEARBY_MILES_CHOICES, String(CONFIG.nearbyMiles))),
  selectedId: null,   // the plane you picked, or null

  nextPathMode() {
    this.setPathMode(nextInList(PATH_MODES, this.pathMode));
  },

  nextLabelDensity() {
    this.setLabelDensity(nextInList(LABEL_DENSITIES, this.labelDensity));
  },

  setPathMode(mode) {
    this.pathMode = mode;
    saveChoice(PATH_MODE_KEY, mode);
  },

  setLabelDensity(density) {
    this.labelDensity = density;
    saveChoice(LABEL_DENSITY_KEY, density);
  },

  setUnits(units) {
    this.units = units;
    saveChoice(UNITS_KEY, units);
  },

  setNearbyMiles(miles) {
    this.nearbyMiles = miles;
    saveChoice(NEARBY_MILES_KEY, String(miles));
  },

  isNearby(plane) {
    return plane.trueDistance <= this.nearbyMiles * METERS_PER_MILE;
  },

  // Does this plane get a path? "full" paths are longer, with minute marks.
  pathFor(plane) {
    if (plane.id === this.selectedId && this.pathMode !== "off") return "full";
    if (this.pathMode === "all") return "short";
    if (this.pathMode === "nearby" && this.isNearby(plane)) return "short";
    return "none";
  },

  hudText() {
    return `Paths: ${capitalize(this.pathMode)} (${distanceText(this.nearbyMiles)})   Labels: ${capitalize(this.labelDensity)}`;
  },
};

// Which planes get a label: a set of plane ids.
function pickLabeledPlanes(planes, selectedId, density) {
  const byPriority = [...planes].sort((a, b) => labelPriority(a, selectedId) - labelPriority(b, selectedId));
  const chosen = [];
  for (const plane of byPriority) {
    if (chosen.length >= MAX_LABELS[density]) break;
    const crowded = chosen.some((other) => degreesApart(plane.position, other.position) < LABEL_GAP_DEGREES);
    if (plane.id === selectedId || !crowded) chosen.push(plane);
  }
  return new Set(chosen.map((plane) => plane.id));
}

// Smaller is more important: the picked plane, then the closest planes.
function labelPriority(plane, selectedId) {
  if (plane.id === selectedId) return -1;
  return plane.trueDistance;
}

// The angle between two spots in the sky, seen from the player.
function degreesApart(a, b) {
  const lengths = Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z);
  if (lengths === 0) return 180;
  const cos = (a.x * b.x + a.y * b.y + a.z * b.z) / lengths;
  return toDegrees(Math.acos(Math.min(1, Math.max(-1, cos))));
}

function nextInList(list, current) {
  return list[(list.indexOf(current) + 1) % list.length];
}

function capitalize(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function readChoice(key, choices, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return choices.includes(saved) ? saved : fallback;
  } catch (error) {
    console.warn("Could not read " + key + ":", error);
    return fallback;
  }
}

function saveChoice(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (error) {
    console.warn("Could not save " + key + ":", error);
  }
}

// ---------- sky-view-controls: buttons and keys that change the view ----------
AFRAME.registerComponent("sky-view-controls", {
  init() {
    const right = document.querySelector("#right-hand");
    right.addEventListener("thumbstickdown", () => SkyView.nextPathMode());
    right.addEventListener("gripdown", () => SkyView.nextLabelDensity());
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (key === "m") SkyView.nextPathMode();
      if (key === "l") SkyView.nextLabelDensity();
    });
    // Remember which plane is picked, for amber color, labels and full paths.
    this.el.addEventListener("plane-picked", (event) => { SkyView.selectedId = event.detail.planeEl.planeData.id; });
    this.el.addEventListener("info-close", () => { SkyView.selectedId = null; });
    this.el.addEventListener("plane-gone", (event) => {
      if (event.detail.planeEl.planeData.id === SkyView.selectedId) SkyView.selectedId = null;
    });
  },
});
