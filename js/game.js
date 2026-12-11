// ============================================================
// THE SKY: puts planes in the sky and moves them.
// Each plane wears a ring so you can find it from far away.
// The ring turns green when you point at the plane.
// ============================================================

// Which plane source to use: real planes if we know where you are
// and have a plane proxy address, otherwise pretend planes.
function choosePlaneSource() {
  if (CONFIG.liveDataUrl && PlayerLocation.get()) return LivePlaneSource;
  return SimPlaneSource;
}

// The rings live on their own layer, which the binocular camera does not film.
const MARKER_LAYER = 5;
const MARKER_SIZE = 0.045;          // ring size compared to its distance (about 2.5 degrees across)
const MARKER_COLOR = "#ffb020";     // orange: a plane you can point at
// Green (AIMED_COLOR, in pointer.js) means you are pointing at this plane.
let markerTexture = null;           // drawn once, then shared by every ring

// Draw a white ring on a small canvas. Each ring tints it orange or green.
function drawMarkerTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.stroke();
  return new THREE.CanvasTexture(canvas);
}

function makeMarker() {
  if (!markerTexture) markerTexture = drawMarkerTexture();
  const marker = new THREE.Sprite(new THREE.SpriteMaterial({
    map: markerTexture, color: MARKER_COLOR, transparent: true, depthTest: false, fog: false,
  }));
  marker.renderOrder = 900;   // draw rings on top of the sky
  marker.layers.set(MARKER_LAYER);
  return marker;
}

// ---------- flying-plane: one plane moving across the sky ----------
AFRAME.registerComponent("flying-plane", {
  init() {
    this.velocity = new THREE.Vector3();
    this.facing = new THREE.Vector3();
    buildPlaneModel(this.el, this.el.planeData);
    this.marker = makeMarker();
    this.el.object3D.add(this.marker);
    this.el.sceneEl.camera.layers.enable(MARKER_LAYER);   // the player's eyes see rings
    this.updateFromSource(this.el.planeData);
  },

  remove() {
    this.marker.material.dispose();
  },

  // The plane source sent a fresh position and speed.
  updateFromSource(plane) {
    this.el.planeData = plane;
    this.el.object3D.position.set(plane.position.x, plane.position.y, plane.position.z);
    this.velocity.set(plane.velocity.x, plane.velocity.y, plane.velocity.z);
    // Real planes say which way their nose points. Pretend planes point where they fly.
    this.facing.copy(plane.facing || plane.velocity);
    const scale = plane.displayScale || 1;
    this.el.object3D.scale.setScalar(scale);
    this.marker.scale.setScalar(this.ringSize() / scale);   // same size on screen, near or far
    this.needsAiming = true;
  },

  // How wide the ring is, in meters, at the plane's distance.
  ringSize() {
    return this.el.object3D.position.length() * MARKER_SIZE;
  },

  // Green when someone points at this plane, orange otherwise.
  setAimed(aimed) {
    this.marker.material.color.set(aimed ? AIMED_COLOR : MARKER_COLOR);
  },

  // Runs every frame: move forward a little bit.
  tick(time, timeDelta) {
    const object = this.el.object3D;
    if (this.needsAiming) {
      // Point the nose the way the plane is flying.
      object.lookAt(object.position.clone().add(this.facing));
      this.needsAiming = false;
    }
    const seconds = Math.min(timeDelta / 1000, 0.1);   // skip big jumps after a pause
    object.position.addScaledVector(this.velocity, seconds);
  },
});

// ---------- sky-spy-game: keeps the planes in step with the plane source ----------
AFRAME.registerComponent("sky-spy-game", {
  init() {
    this.planeSource = choosePlaneSource();
    this.planeEls = {};          // planes in the sky, found by id
    this.planeLayer = document.querySelector("#planes");
    window.addEventListener("pointerdown", () => Effects.unlockSound());
    this.el.addEventListener("enter-vr", () => Effects.unlockSound());
    this.el.addEventListener("north-changed", () => this.syncWithSource());
    this.syncWithSource();
    this.syncTimer = setInterval(() => this.syncWithSource(), CONFIG.syncSeconds * 1000);
  },

  remove() {
    clearInterval(this.syncTimer);
  },

  // Ask the plane source what is flying, then add, update or remove planes.
  async syncWithSource() {
    let planes;
    try {
      planes = await this.planeSource.getPlanes();
    } catch (error) {
      console.error("The plane source failed:", error);
      return;
    }
    this.showSourceStatus();
    try {
      this.placePlanes(planes);
    } catch (error) {
      console.error("Could not put the planes in the sky:", error);
    }
  },

  // Add new planes, move the ones we already have, and remove the ones that left.
  placePlanes(planes) {
    const stillFlying = new Set();
    for (const plane of planes) {
      stillFlying.add(plane.id);
      if (this.planeEls[plane.id]) this.updatePlane(plane);
      else this.addPlane(plane);
    }
    for (const id of Object.keys(this.planeEls)) {
      if (!stillFlying.has(id)) this.removePlane(id);
    }
  },

  addPlane(plane) {
    const planeEl = document.createElement("a-entity");
    planeEl.planeData = plane;
    planeEl.setAttribute("position", plane.position);
    planeEl.setAttribute("flying-plane", "");
    this.planeLayer.appendChild(planeEl);
    this.planeEls[plane.id] = planeEl;
  },

  updatePlane(plane) {
    const flyer = this.planeEls[plane.id].components["flying-plane"];
    if (flyer) flyer.updateFromSource(plane);
  },

  removePlane(id) {
    this.el.emit("plane-gone", { planeEl: this.planeEls[id] });
    this.planeEls[id].remove();
    delete this.planeEls[id];
  },

  // Real or pretend planes? Shown on the ground in front of you.
  showSourceStatus() {
    const status = this.planeSource.getStatus ? this.planeSource.getStatus() : "Pretend planes";
    const statusEl = document.querySelector("#source-text");
    if (statusEl.getAttribute("value") !== status) statusEl.setAttribute("value", status);
  },
});
