// ============================================================
// POINTER: point a controller at a plane's ring. When you are close,
// the laser snaps to the plane and the ring turns green.
// Pull the trigger to see the plane's info. Pull it at empty sky,
// or press A, B, X or Y, to close the info.
//
// While the settings panel is open (js/settings-panel.js), pointers press its buttons instead.
//
// On a computer: the middle of the screen is your pointer.
// Drag to look, click to pick a plane, and press Esc to close the info.
// ============================================================

const LASER_LENGTH = 3;            // meters, when not pointing at a plane
const LASER_COLOR = "#ffffff";
const AIMED_COLOR = "#3cff6b";    // green: you are pointing at a plane (rings, laser, info panel)
const CLOSE_BUTTONS = ["abuttondown", "bbuttondown", "xbuttondown", "ybuttondown"];
const CLICK_WIGGLE_PIXELS = 6;     // a mouse click can move this much and still count

const allPointers = [];            // every pointer, so rings know who aims at them

// Find the plane closest to a pointing direction, within maxDegrees. Null if none.
function findAimedPlane(origin, direction, maxDegrees) {
  const toPlane = new THREE.Vector3();
  let best = null;
  let bestAngle = THREE.MathUtils.degToRad(maxDegrees);
  for (const planeEl of document.querySelectorAll("[flying-plane]")) {
    planeEl.object3D.getWorldPosition(toPlane).sub(origin);
    const angle = toPlane.angleTo(direction);
    if (angle < bestAngle) {
      bestAngle = angle;
      best = planeEl;
    }
  }
  return best;
}

// Color every ring: green if any pointer aims at it, orange if not.
function updateRingColors() {
  const aimed = new Set(allPointers.map((pointer) => pointer.aimedEl).filter(Boolean));
  for (const planeEl of document.querySelectorAll("[flying-plane]")) {
    const flyer = planeEl.components["flying-plane"];
    if (flyer) flyer.setAimed(aimed.has(planeEl));
  }
}

// True if the left mouse button went up close to where it went down,
// so it was a click and not a drag to look around.
function wasAClick(mouseDownAt, event) {
  if (event.button !== 0 || !mouseDownAt) return false;
  const moved = Math.hypot(event.clientX - mouseDownAt.x, event.clientY - mouseDownAt.y);
  return moved < CLICK_WIGGLE_PIXELS;
}

// True in the headset, in VR or AR. A-Frame marks AR with "ar-mode", not "vr-mode".
function inHeadset(sceneEl) {
  return sceneEl.is("vr-mode") || sceneEl.is("ar-mode");
}

// Are the binoculars up? Then they handle picking, not the pointers.
function binocularsAreOpen() {
  const binoculars = document.querySelector("#head").components.binoculars;
  return Boolean(binoculars && binoculars.isOpen);
}

// ---------- plane-pointer: on each controller ----------
AFRAME.registerComponent("plane-pointer", {
  init() {
    this.aimedEl = null;
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.makeLaser();
    allPointers.push(this);
    this.el.addEventListener("triggerdown", () => this.pick());
    for (const button of CLOSE_BUTTONS) {
      this.el.addEventListener(button, () => this.el.sceneEl.emit("info-close"));
    }
  },

  remove() {
    allPointers.splice(allPointers.indexOf(this), 1);
    this.el.sceneEl.object3D.remove(this.laser);
  },

  // Our own laser line, so it can bend to the plane it snaps to.
  makeLaser() {
    const shape = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.laser = new THREE.Line(shape, new THREE.LineBasicMaterial({ color: LASER_COLOR, fog: false }));
    this.laser.frustumCulled = false;   // it can reach far away planes
    this.laser.visible = false;
    this.el.sceneEl.object3D.add(this.laser);
  },

  tick() {
    this.hideBuiltInLaser();
    const ready = inHeadset(this.el.sceneEl) && this.readRay() && !binocularsAreOpen();
    this.laser.visible = ready;
    const panel = openSettingsPanel();   // while settings are open, point at them, not at planes
    this.panelPoint = ready && panel ? panel.aim(this, this.origin, this.direction) : null;
    const aimedEl = ready && !panel ? findAimedPlane(this.origin, this.direction, CONFIG.snapDegrees) : null;
    if (aimedEl !== this.aimedEl) this.changeAim(aimedEl);
    if (ready) this.drawLaser();
  },

  // laser-controls draws a straight laser. We hide it and draw our own.
  hideBuiltInLaser() {
    const line = this.el.getAttribute("line");
    if (line && line.visible) this.el.setAttribute("line", "visible", false);
  },

  // Where the controller points. laser-controls knows the right angle for each controller.
  readRay() {
    const raycaster = this.el.components.raycaster;
    const controls = this.el.components["tracked-controls"];
    if (!raycaster || !controls || !controls.controller) return false;   // controller not awake
    raycaster.updateOriginDirection();
    this.origin.copy(raycaster.raycaster.ray.origin);
    this.direction.copy(raycaster.raycaster.ray.direction);
    return true;
  },

  changeAim(aimedEl) {
    this.aimedEl = aimedEl;
    updateRingColors();
    if (aimedEl) Effects.vibrate(this.el, 0.15, 20);   // a tiny tick when the laser snaps on
  },

  drawLaser() {
    const end = new THREE.Vector3();
    if (this.aimedEl) this.aimedEl.object3D.getWorldPosition(end);
    else if (this.panelPoint) end.copy(this.panelPoint);
    else end.copy(this.direction).multiplyScalar(LASER_LENGTH).add(this.origin);
    this.laser.geometry.setFromPoints([this.origin, end]);
    this.laser.material.color.set(this.aimedEl ? AIMED_COLOR : LASER_COLOR);
  },

  // Trigger: show this plane's info, or close the info if we point at empty sky.
  pick() {
    if (binocularsAreOpen()) return;   // the binoculars handle the trigger themselves
    if (skyIsCalibrating()) return;    // the trigger turns the dome while setting north
    Effects.unlockSound();
    const panel = openSettingsPanel();
    if (panel) {
      panel.click(this.origin, this.direction, this.el);
      return;
    }
    if (this.aimedEl) {
      this.el.sceneEl.emit("plane-picked", { planeEl: this.aimedEl, handEl: this.el });
    } else {
      this.el.sceneEl.emit("info-close");
    }
  },
});

// ---------- screen-pointer: the middle of the screen, on a computer ----------
AFRAME.registerComponent("screen-pointer", {
  init() {
    this.aimedEl = null;
    this.mouseDownAt = null;
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    allPointers.push(this);
    window.addEventListener("mousedown", (event) => {
      if (event.button === 0) this.mouseDownAt = { x: event.clientX, y: event.clientY };
    });
    window.addEventListener("mouseup", (event) => this.clickToPick(event));
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.el.sceneEl.emit("info-close");
    });
  },

  tick() {
    const ready = !inHeadset(this.el.sceneEl) && !binocularsAreOpen();
    const panel = openSettingsPanel();
    let aimedEl = null;
    if (ready) {
      const camera = this.el.getObject3D("camera");
      camera.getWorldPosition(this.origin);
      camera.getWorldDirection(this.direction);
      if (panel) panel.aim(this, this.origin, this.direction);
      else aimedEl = findAimedPlane(this.origin, this.direction, CONFIG.snapDegrees);
    }
    if (aimedEl !== this.aimedEl) {
      this.aimedEl = aimedEl;
      updateRingColors();
    }
  },

  // A click (not a drag) picks the plane in the middle of the screen.
  clickToPick(event) {
    if (event.target.tagName !== "CANVAS" || !wasAClick(this.mouseDownAt, event)) return;
    if (binocularsAreOpen() || skyIsCalibrating()) return;
    const panel = openSettingsPanel();
    if (panel) {
      panel.click(this.origin, this.direction, null);
      return;
    }
    if (this.aimedEl) this.el.sceneEl.emit("plane-picked", { planeEl: this.aimedEl, handEl: null });
    else this.el.sceneEl.emit("info-close");
  },
});
