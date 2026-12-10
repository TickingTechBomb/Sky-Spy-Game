// ============================================================
// THE GAME: puts planes in the sky, moves them, and catches them.
// ============================================================

// Which plane source to use. Later we can switch to a live source here.
function choosePlaneSource() {
  return SimPlaneSource;
}

// ---------- flying-plane: one plane moving across the sky ----------
AFRAME.registerComponent("flying-plane", {
  init() {
    const plane = this.el.planeData;
    this.velocity = new THREE.Vector3(plane.velocity.x, plane.velocity.y, plane.velocity.z);
    this.needsAiming = true;
    buildPlaneModel(this.el, plane);
  },

  // The plane source sent a fresh position and speed.
  updateFromSource(plane) {
    this.el.planeData = plane;
    this.el.object3D.position.set(plane.position.x, plane.position.y, plane.position.z);
    this.velocity.set(plane.velocity.x, plane.velocity.y, plane.velocity.z);
    this.needsAiming = true;
  },

  // Runs every frame: move forward a little bit.
  tick(time, timeDelta) {
    const object = this.el.object3D;
    if (this.needsAiming) {
      // Point the nose the way the plane is flying.
      object.lookAt(object.position.clone().add(this.velocity));
      this.needsAiming = false;
    }
    const seconds = Math.min(timeDelta / 1000, 0.1);   // skip big jumps after a pause
    object.position.addScaledVector(this.velocity, seconds);
  },
});

// ---------- sky-spy-game: the main game, attached to the scene ----------
AFRAME.registerComponent("sky-spy-game", {
  init() {
    this.planeSource = choosePlaneSource();
    this.planeEls = {};          // planes in the sky, found by id
    this.caughtIds = new Set();  // planes already caught, so they do not come back
    this.score = 0;
    this.planesCaught = 0;
    this.planeLayer = document.querySelector("#planes");
    // The laser (or mouse) sends "mousedown" to whatever it points at.
    this.planeLayer.addEventListener("mousedown", (event) => this.tryToCatch(event));
    window.addEventListener("pointerdown", () => Effects.unlockSound());
    this.el.addEventListener("enter-vr", () => Effects.unlockSound());
    this.showScore();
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
      if (this.caughtIds.has(plane.id)) continue;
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
    const planeEl = this.planeEls[id];
    delete this.planeEls[id];
    if (planeEl && !planeEl.dataset.caught) planeEl.remove();
  },

  tryToCatch(event) {
    const planeEl = event.target.closest("[flying-plane]");
    if (!planeEl || planeEl.dataset.caught) return;   // missed, or already caught
    const plane = planeEl.planeData;
    planeEl.dataset.caught = "yes";
    event.target.classList.remove("catchable");   // the lasers stop seeing it
    this.caughtIds.add(plane.id);
    if (this.planeSource.markCaught) this.planeSource.markCaught(plane.id);

    const card = Cards.makeCard(plane);
    this.addPoints(card.points);
    this.celebrate(plane, planeEl, event.detail && event.detail.cursorEl);
    Cards.show(card);
    this.shrinkAway(planeEl);
  },

  celebrate(plane, planeEl, handEl) {
    Effects.unlockSound();
    Effects.playCatchSound(plane.stars);
    Effects.vibrate(handEl, plane.stars);
    Effects.burst(planeEl.object3D.position, CONFIG.rarity[plane.stars].color);
  },

  // The caught plane spins down to nothing, then disappears.
  shrinkAway(planeEl) {
    planeEl.setAttribute("animation__caught", "property: scale; to: 0.01 0.01 0.01; dur: 600; easing: easeInBack");
    planeEl.addEventListener("animationcomplete__caught", () => planeEl.remove());
  },

  addPoints(points) {
    this.score += points;
    this.planesCaught += 1;
    this.showScore();
  },

  showScore() {
    document.querySelector("#score-text").setAttribute("value",
      `Score: ${this.score}\nPlanes caught: ${this.planesCaught}`);
  },
});
