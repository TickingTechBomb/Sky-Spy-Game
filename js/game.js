// ============================================================
// THE SKY: puts planes in the sky and moves them.
// Each plane wears a glowing glyph (js/sky-glyphs.js) so you can find
// it from far away, and the closest ones get a label.
// The glyph turns green when you point at it and amber once picked.
// ============================================================

// Which plane source to use: real planes if we know where you are
// and have a plane proxy address, otherwise mock planes.
// Add ?mock to the address to test with mock planes anyway.
function choosePlaneSource() {
  const wantsMock = new URLSearchParams(window.location.search).has("mock");
  if (!wantsMock && CONFIG.liveDataUrl && PlayerLocation.get()) return LivePlaneSource;
  return MockPlaneSource;
}

// Glyphs, labels and paths live on their own layer, which the binocular camera does not film.
const MARKER_LAYER = 5;
const STALE_OPACITY = 0.35;   // how see-through a plane looks once its data is old

// ---------- flying-plane: one plane moving across the sky ----------
AFRAME.registerComponent("flying-plane", {
  init() {
    this.velocity = new THREE.Vector3();
    this.spot = new THREE.Vector3();    // where the data says the plane is now
    this.drift = new THREE.Vector3();   // the gap between where we show it and that spot; fades to nothing
    this.placed = false;
    this.facing = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.aimed = false;
    this.label = null;   // made the first time this plane gets a label
    // Drawn models are for the binoculars. Only the closest planes get one, to keep the headset fast.
    if (this.el.withModel) buildPlaneModel(this.el, this.el.planeData);
    this.glyph = makeGlyph(this.el.planeData.glyph || "unknown");
    this.el.object3D.add(this.glyph);
    this.el.sceneEl.camera.layers.enable(MARKER_LAYER);   // the player's eyes see glyphs
    this.updateFromSource(this.el.planeData);
  },

  remove() {
    this.glyph.material.dispose();   // the shape picture is shared, so it stays
    if (this.label) {
      this.label.material.map.dispose();
      this.label.material.dispose();
    }
  },

  // The plane source sent a fresh position and speed.
  updateFromSource(plane) {
    this.el.planeData = plane;
    this.spot.set(plane.position.x, plane.position.y, plane.position.z);
    this.startGlide();
    this.el.object3D.position.copy(this.spot).add(this.drift);
    this.velocity.set(plane.velocity.x, plane.velocity.y, plane.velocity.z);
    // Real planes say which way their nose points. Pretend planes point where they fly.
    this.facing.copy(plane.facing || plane.velocity);
    this.scale = plane.displayScale || 1;
    this.el.object3D.scale.setScalar(this.scale);
    this.glyph.scale.setScalar(this.markerSize() / this.scale);   // same size on screen, near or far
    this.refreshColor();
    this.refreshFade();
    this.needsAiming = true;
  },

  // New data rarely matches our guess exactly. Instead of jumping, the plane
  // keeps showing where it was and glides to the new spot (see tick).
  // A big miss (or the very first spot) is shown straight away.
  startGlide() {
    const shown = this.el.object3D.position;
    this.drift.subVectors(shown, this.spot);
    const missDegrees = THREE.MathUtils.radToDeg(this.drift.length() / this.spot.length());
    if (!this.placed || missDegrees > CONFIG.jumpDegrees) this.drift.set(0, 0, 0);
    this.placed = true;
  },

  // Planes we have not heard from in a while fade, because their spot is only a guess.
  refreshFade() {
    const opacity = this.fadeOpacity();
    this.glyph.material.opacity = opacity;
    if (this.label) this.label.material.opacity = opacity;
  },

  fadeOpacity() {
    return this.el.planeData.dataAgeSeconds > CONFIG.stalePlaneSeconds ? STALE_OPACITY : 1;
  },

  // How wide the glyph is, in meters, at the plane's distance.
  markerSize() {
    const kindScale = GLYPH_SCALE[this.el.planeData.glyph] || 1;
    return this.el.object3D.position.length() * GLYPH_SIZE * kindScale;
  },

  setAimed(aimed) {
    this.aimed = aimed;
    this.refreshColor();
  },

  // Amber when picked, green when pointed at, otherwise the altitude color.
  currentColor() {
    if (this.el.planeData.id === SkyView.selectedId) return SELECTED_COLOR;
    if (this.aimed) return AIMED_COLOR;
    return altitudeColor(planeAltitudeFeet(this.el.planeData));
  },

  refreshColor() {
    const color = this.currentColor();
    this.glyph.material.color.set(color);
    if (this.label && this.label.visible) paintLabel(this.label, labelLines(this.el.planeData, SkyView.labelDensity), color);
  },

  // Show or hide this plane's label.
  showLabel(show) {
    if (!show && !this.label) return;
    if (!this.label) {
      this.label = makeLabel();
      this.el.object3D.add(this.label);
    }
    this.label.visible = show;
    if (!show) return;
    this.label.material.opacity = this.fadeOpacity();   // the glyph may not be made yet, so only the label
    const width = this.el.object3D.position.length() * LABEL_SIZE / this.scale;
    this.label.scale.set(width, width * LABEL_HEIGHT / LABEL_WIDTH, 1);
    paintLabel(this.label, labelLines(this.el.planeData, SkyView.labelDensity), this.currentColor());
  },

  // Runs every frame: move forward a little bit.
  tick(time, timeDelta) {
    const object = this.el.object3D;
    if (this.needsAiming) {
      // Point the nose the way the plane is flying.
      object.lookAt(object.position.clone().add(this.facing));
      aimGlyph(this.glyph, this.el.sceneEl.camera.getWorldPosition(this.eye), this.facing);
      this.needsAiming = false;
    }
    const seconds = Math.min(timeDelta / 1000, 0.1);   // skip big jumps after a pause
    this.spot.addScaledVector(this.velocity, seconds);
    this.drift.multiplyScalar(Math.exp(-3 * seconds / CONFIG.blendSeconds));   // 95% gone after blendSeconds
    object.position.copy(this.spot).add(this.drift);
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
  // Planes come closest first, so the first few get drawn models.
  placePlanes(planes) {
    const stillFlying = new Set();
    planes.forEach((plane, index) => {
      stillFlying.add(plane.id);
      if (this.planeEls[plane.id]) this.updatePlane(plane);
      else this.addPlane(plane, index < CONFIG.maxModels);
    });
    for (const id of Object.keys(this.planeEls)) {
      if (!stillFlying.has(id)) this.removePlane(id);
    }
    this.updateLabels(planes);
    this.el.emit("traffic-updated", { planes: planes });   // sky-paths.js draws the paths
  },

  // Label the most useful planes, without piling labels on top of each other.
  updateLabels(planes) {
    const labeled = pickLabeledPlanes(planes, SkyView.selectedId, SkyView.labelDensity);
    for (const [id, planeEl] of Object.entries(this.planeEls)) {
      const flyer = planeEl.components["flying-plane"];
      if (flyer) flyer.showLabel(labeled.has(id));
    }
  },

  addPlane(plane, withModel) {
    const planeEl = document.createElement("a-entity");
    planeEl.planeData = plane;
    planeEl.withModel = withModel;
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
