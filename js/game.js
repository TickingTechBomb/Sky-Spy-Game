// ============================================================
// THE GAME: puts planes in the sky, moves them, and scores photos.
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

// Colors for the notes shown in the binoculars.
const GOOD_NEWS_COLOR = READY_COLOR;   // the same green as a ready frame
const BAD_NEWS_COLOR = "#ffb347";
const PERFECT_FRAMING = 0.995;         // 99.5% or more inside the box counts as perfect

// ---------- sky-spy-game: the main game, attached to the scene ----------
AFRAME.registerComponent("sky-spy-game", {
  init() {
    this.planeSource = choosePlaneSource();
    this.planeEls = {};          // planes in the sky, found by id
    this.framing = null;         // the best-framed plane in the binoculars right now
    this.pendingCard = null;     // a new card waiting for the binoculars to come down
    this.score = 0;
    this.photos = 0;
    this.coins = 0;
    this.planeLayer = document.querySelector("#planes");
    this.el.addEventListener("binocular-snap", (event) => this.takePicture(event.detail.handEl));
    this.el.addEventListener("binoculars-closed", () => this.showPendingCard());
    window.addEventListener("pointerdown", () => Effects.unlockSound());
    this.el.addEventListener("enter-vr", () => Effects.unlockSound());
    this.showScore();
    this.syncWithSource();
    this.syncTimer = setInterval(() => this.syncWithSource(), CONFIG.syncSeconds * 1000);
  },

  remove() {
    clearInterval(this.syncTimer);
  },

  getBinoculars() {
    return document.querySelector("#head").components.binoculars;
  },

  // Every frame while the binoculars are up: find the best-framed plane.
  tick() {
    const binoculars = this.getBinoculars();
    if (!binoculars || !binoculars.isOpen) {
      this.framing = null;
      return;
    }
    this.framing = findBestFraming(Object.values(this.planeEls), binoculars.telephoto);
    if (this.framing) this.framing.blocked = isViewBlocked(this.framing.planeEl, binoculars.telephoto);
    binoculars.setFraming(this.framing);
  },

  // ---------- Planes from the plane source ----------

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
    this.planeEls[id].remove();
    delete this.planeEls[id];
  },

  // ---------- Taking photos ----------

  takePicture(handEl) {
    const binoculars = this.getBinoculars();
    Effects.unlockSound();
    Effects.playShutter();
    const verdict = judgeFraming(this.framing);
    if (!verdict.ready) {
      binoculars.showMessage(verdict.text, BAD_NEWS_COLOR, false);
      Effects.playMiss();
      return;
    }
    const planeEl = this.framing.planeEl;
    if (planeEl.dataset.photographed) {
      binoculars.showMessage("You already got this one!", BAD_NEWS_COLOR, false);
      return;
    }
    planeEl.dataset.photographed = "yes";   // one photo per plane flying by
    const photo = takePhoto(this.el.renderer, binoculars.renderTarget);
    this.rewardPhoto(planeEl, this.framing.inside, photo, handEl || binoculars.rightHand);
  },

  // Points depend on rarity and framing. A perfect frame also wins a coin.
  rewardPhoto(planeEl, inside, photo, handEl) {
    const plane = planeEl.planeData;
    const perfect = inside >= PERFECT_FRAMING;
    const capture = {
      framing: Math.floor(inside * 100),
      points: Math.round(plane.points * inside),
      coins: perfect ? 1 : 0,
    };
    this.score += capture.points;
    this.photos += 1;
    this.coins += capture.coins;
    this.showScore();
    const text = perfect ? `PERFECT! +${capture.points} and a coin` : `Great shot! +${capture.points}`;
    this.getBinoculars().showMessage(text, GOOD_NEWS_COLOR, true);
    Effects.playCatchSound(plane.stars);
    Effects.vibrate(handEl, plane.stars);
    Effects.burst(planeEl.object3D.position, CONFIG.rarity[plane.stars].color);
    this.pendingCard = { card: Cards.makeCard(plane, capture, photo), photo: photo };
  },

  // The card shows up once the binoculars come down, so you can see it.
  showPendingCard() {
    if (!this.pendingCard) return;
    Cards.show(this.pendingCard.card, this.pendingCard.photo);
    this.pendingCard = null;
  },

  showScore() {
    document.querySelector("#score-text").setAttribute("value",
      `Score: ${this.score}\nPhotos: ${this.photos}   Coins: ${this.coins}`);
  },
});
