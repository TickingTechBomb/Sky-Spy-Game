// ============================================================
// BINOCULARS: press Y on the left controller to bring them up or put them away.
// A second "telephoto" camera draws a zoomed-in view into the lenses.
// The rest of the world stays normal around the lenses, which helps
// stop motion sickness. Push the right thumbstick to zoom, and pull a
// trigger to see the info for the plane in the middle.
//
// On a computer: right-click (or press B) to open or close,
// drag to aim, scroll to zoom and click to pick the plane in the middle.
// ============================================================

const LENS_DISTANCE = 0.4;      // meters in front of your eyes
const LENS_WIDTH = 0.5;         // meters
const LENS_HEIGHT = 0.3125;     // meters (the width divided by 1.6, like a photo)
const LENS_SHAPE = LENS_WIDTH / LENS_HEIGHT;
// How tall the lens view is at 1x zoom, in degrees. At 1x it matches the real world.
const LENS_BASE_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(LENS_HEIGHT / 2 / LENS_DISTANCE));
const OVERLAY_WIDTH = 1024;     // pixels in the frame drawing over the lens
const OVERLAY_HEIGHT = 640;
const READY_COLOR = AIMED_COLOR; // green: a plane is in the middle
const WAITING_COLOR = "#ffffff";
const STICK_DEAD_ZONE = 0.15;   // ignore tiny thumbstick wiggles smaller than this
const WHEEL_ZOOM_SPEED = 0.0015; // how much one bit of mouse-wheel scroll zooms
const CENTER_PICK_SHARE = 0.25; // a plane counts as "in the middle" within this share of the lens height

AFRAME.registerComponent("binoculars", {
  init() {
    this.isOpen = false;
    this.zoom = CONFIG.minZoom;
    this.stickY = 0;
    this.centerPlane = null;   // the plane in the middle of the lens, if any
    this.overlayKey = "";
    this.justOpened = false;   // true for one frame after opening
    this.mouseDownAt = null;   // where the mouse button went down
    this.lensForward = new THREE.Vector3();
    this.headTurn = new THREE.Quaternion();
    this.makeTelephotoCamera();
    this.makeLens();
    this.listenToControllers();
    this.listenToMouseAndKeys();
  },

  // ---------- Setting up ----------

  makeTelephotoCamera() {
    const width = CONFIG.lensResolution;
    this.renderTarget = new THREE.WebGLRenderTarget(width, Math.round(width / LENS_SHAPE));
    this.renderTarget.texture.colorSpace = THREE.SRGBColorSpace;
    this.telephoto = new THREE.PerspectiveCamera(LENS_BASE_FOV, LENS_SHAPE, 0.5, 5000);
  },

  // Two flat pictures in front of your eyes: the zoomed view, and the frame drawn on top.
  makeLens() {
    this.overlayCanvas = document.createElement("canvas");
    this.overlayCanvas.width = OVERLAY_WIDTH;
    this.overlayCanvas.height = OVERLAY_HEIGHT;
    this.overlayTexture = new THREE.CanvasTexture(this.overlayCanvas);
    this.overlayTexture.colorSpace = THREE.SRGBColorSpace;
    const shape = new THREE.PlaneGeometry(LENS_WIDTH, LENS_HEIGHT);
    const view = new THREE.Mesh(shape, onTopMaterial({ map: this.renderTarget.texture }));
    const overlay = new THREE.Mesh(shape, onTopMaterial({ map: this.overlayTexture }));
    view.renderOrder = 1000;      // draw after everything else...
    overlay.renderOrder = 1001;   // ...and the frame after the view
    this.lensRoot = new THREE.Group();
    this.lensRoot.add(view, overlay);
    this.lensRoot.position.set(0, 0, -LENS_DISTANCE);
    this.lensRoot.visible = false;
    this.lensIsAttached = false;
  },

  listenToControllers() {
    const leftHand = document.querySelector("#left-hand");
    const rightHand = document.querySelector("#right-hand");
    leftHand.addEventListener("ybuttondown", () => this.setOpen(!this.isOpen));
    this.el.sceneEl.addEventListener("exit-vr", () => {
      if (this.isOpen) this.setOpen(false);   // leaving the headset puts them down
    });
    rightHand.addEventListener("thumbstickmoved", (event) => {
      this.stickY = Math.abs(event.detail.y) < STICK_DEAD_ZONE ? 0 : event.detail.y;
    });
    for (const hand of [leftHand, rightHand]) {
      hand.addEventListener("triggerdown", () => {
        if (this.isOpen) this.pickCenterPlane(hand);
      });
    }
  },

  listenToMouseAndKeys() {
    window.addEventListener("contextmenu", (event) => {
      if (event.target.tagName !== "CANVAS") return;
      event.preventDefault();   // no right-click menu over the game
      this.toggleMouseBinoculars();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "b" || event.key === "B") this.toggleMouseBinoculars();
      if (event.key === "Escape" && this.isOpen) this.toggleMouseBinoculars();
    });
    window.addEventListener("wheel", (event) => {
      if (!this.isOpen) return;
      event.preventDefault();
      this.setZoom(this.zoom * Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED));
    }, { passive: false });
    window.addEventListener("mousedown", (event) => {
      if (event.button === 0) this.mouseDownAt = { x: event.clientX, y: event.clientY };
    });
    window.addEventListener("mousemove", (event) => this.dragToAim(event));
    window.addEventListener("mouseup", (event) => this.clickToPick(event));
  },

  // ---------- Every frame ----------

  tick(time, timeDelta) {
    const seconds = Math.min(timeDelta / 1000, 0.1);
    this.attachLensToHead();
    if (!this.isOpen) return;
    this.setZoom(this.zoom * Math.exp(-this.stickY * CONFIG.zoomSpeed * seconds));
    this.aimTelephoto(seconds);
    this.renderTelephoto();
    this.findCenterPlane();
    this.drawOverlay();
  },

  // The lens rides on the headset camera, so it stays in front of your eyes.
  attachLensToHead() {
    if (this.lensIsAttached) return;
    const headCamera = this.el.getObject3D("camera");
    if (!headCamera) return;
    headCamera.add(this.lensRoot);
    this.lensIsAttached = true;
  },

  setOpen(open) {
    this.isOpen = open;
    this.lensRoot.visible = open;
    this.zoom = CONFIG.minZoom;   // start wide, so the plane is easy to find
    this.justOpened = true;
    this.centerPlane = null;
    this.overlayKey = "";
    // On a computer, we turn the view ourselves while open, more slowly when zoomed in.
    this.el.setAttribute("look-controls", "mouseEnabled", !open);
    this.el.sceneEl.emit(open ? "binoculars-opened" : "binoculars-closed");
  },

  setZoom(zoom) {
    this.zoom = Math.min(CONFIG.maxZoom, Math.max(CONFIG.minZoom, zoom));
  },

  // ---------- Aiming and drawing the zoomed view ----------

  aimTelephoto(seconds) {
    const headCamera = this.el.getObject3D("camera");
    headCamera.getWorldPosition(this.telephoto.position);
    headCamera.getWorldQuaternion(this.headTurn);
    if (this.justOpened) {
      this.telephoto.quaternion.copy(this.headTurn);
      this.justOpened = false;
    } else {
      // At high zoom, follow the head more slowly so the view does not shake.
      const follow = Math.min(1, seconds * 40 / (this.zoom * CONFIG.lensSteadiness));
      this.telephoto.quaternion.slerp(this.headTurn, follow);
    }
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(LENS_BASE_FOV / 2)) / this.zoom;
    this.telephoto.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight));
    this.telephoto.updateProjectionMatrix();
    this.telephoto.updateMatrixWorld();
  },

  renderTelephoto() {
    const renderer = this.el.sceneEl.renderer;
    const xrWasOn = renderer.xr.enabled;
    this.lensRoot.visible = false;   // the lens must not film itself
    renderer.xr.enabled = false;
    renderer.setRenderTarget(this.renderTarget);
    renderer.render(this.el.sceneEl.object3D, this.telephoto);
    renderer.setRenderTarget(null);
    renderer.xr.enabled = xrWasOn;
    this.lensRoot.visible = true;
  },

  // ---------- Picking the plane in the middle ----------

  findCenterPlane() {
    this.telephoto.getWorldDirection(this.lensForward);
    const reachDegrees = this.telephoto.fov * CENTER_PICK_SHARE;
    this.centerPlane = findAimedPlane(this.telephoto.position, this.lensForward, reachDegrees);
  },

  // Put the binoculars down and show the info for the plane in the middle.
  pickCenterPlane(handEl) {
    if (!this.centerPlane) {
      Effects.vibrate(handEl, 0.1, 30);   // nothing there
      return;
    }
    this.el.sceneEl.emit("plane-picked", { planeEl: this.centerPlane, handEl: handEl });
    // Close a moment later, so the same click or trigger pull does not
    // also reach the pointer and count as a click on empty sky.
    setTimeout(() => this.setOpen(false), 0);
  },

  // Only redraw the frame picture when something on it changed.
  drawOverlay() {
    const label = this.centerPlane ? this.centerPlane.planeData.model : "Find a ring";
    const key = [this.zoom.toFixed(1), label].join("|");
    if (key === this.overlayKey) return;
    this.overlayKey = key;
    paintBinocularOverlay(this.overlayCanvas.getContext("2d"), {
      zoom: this.zoom, label: label, ready: Boolean(this.centerPlane),
    });
    this.overlayTexture.needsUpdate = true;
  },

  // ---------- Computer controls ----------

  toggleMouseBinoculars() {
    if (inHeadset(this.el.sceneEl)) return;   // in VR, use the Y button
    this.setOpen(!this.isOpen);
  },

  dragToAim(event) {
    if (!this.isOpen || inHeadset(this.el.sceneEl) || !(event.buttons & 1)) return;
    const look = this.el.components["look-controls"];
    const turn = CONFIG.mouseAimSpeed / this.zoom;
    look.yawObject.rotation.y -= event.movementX * turn;
    const pitch = look.pitchObject.rotation.x - event.movementY * turn;
    look.pitchObject.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch));
  },

  // A click (not a drag) picks the plane in the middle.
  clickToPick(event) {
    if (this.isOpen && wasAClick(this.mouseDownAt, event)) this.pickCenterPlane(null);
  },
});

// ---------- Drawing the binocular frame ----------

function paintBinocularOverlay(ctx, state) {
  const w = OVERLAY_WIDTH, h = OVERLAY_HEIGHT;
  const color = state.ready ? READY_COLOR : WAITING_COLOR;
  ctx.clearRect(0, 0, w, h);
  paintLensMask(ctx, w, h);
  paintCrosshair(ctx, w, h, color);
  paintLensText(ctx, w, h, state, color);
}

// Dark everywhere except two round lenses.
function paintLensMask(ctx, w, h) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.92)";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "destination-out";   // cut clear holes
  ctx.fillStyle = "#000";                             // solid, so the holes are fully clear
  for (const x of [w * 0.32, w * 0.68]) {
    ctx.beginPath();
    ctx.arc(x, h / 2, h / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
}

// A circle and a small cross in the middle. Put a plane in the circle.
function paintCrosshair(ctx, w, h, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * CENTER_PICK_SHARE, 0, Math.PI * 2);
  ctx.moveTo(w / 2 - 14, h / 2); ctx.lineTo(w / 2 + 14, h / 2);
  ctx.moveTo(w / 2, h / 2 - 14); ctx.lineTo(w / 2, h / 2 + 14);
  ctx.stroke();
}

function paintLensText(ctx, w, h, state, color) {
  ctx.textAlign = "center";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillStyle = color;
  ctx.fillText(state.label, w / 2, h - 110);
  ctx.fillStyle = WAITING_COLOR;
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(state.zoom.toFixed(1) + "x", w / 2, h - 66);
}
