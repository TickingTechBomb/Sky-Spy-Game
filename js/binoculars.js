// ============================================================
// BINOCULARS: hold both controllers up to your eyes like binoculars.
// A second "telephoto" camera draws a zoomed-in view into the lenses.
// The rest of the world stays normal around the lenses, which helps
// stop motion sickness.
//
// On a computer: right-click (or press B) to open or close,
// drag to aim, scroll to zoom and click to take a photo.
// ============================================================

const LENS_DISTANCE = 0.4;      // meters in front of your eyes
const LENS_WIDTH = 0.5;         // meters
const LENS_HEIGHT = 0.3125;     // meters (the width divided by 1.6, like a photo)
const LENS_SHAPE = LENS_WIDTH / LENS_HEIGHT;
// How tall the lens view is at 1x zoom, in degrees. At 1x it matches the real world.
const LENS_BASE_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(LENS_HEIGHT / 2 / LENS_DISTANCE));
const OVERLAY_WIDTH = 1024;     // pixels in the frame drawing over the lens
const OVERLAY_HEIGHT = 640;
const READY_COLOR = "#3cff6b";  // green: take the photo now!
const WAITING_COLOR = "#ffffff";
const MESSAGE_MS = 1800;       // how long a note like "Great shot!" stays up
const FLASH_MS = 120;          // how long the camera flash lasts

AFRAME.registerComponent("binoculars", {
  init() {
    this.isOpen = false;
    this.openedByMouse = false;
    this.zoom = CONFIG.minZoom;
    this.stickY = 0;
    this.framing = null;      // the game tells us how well a plane is framed
    this.message = null;      // a short note like "Great shot!"
    this.overlayKey = "";
    this.justOpened = false;   // true for one frame after opening
    this.flashUntil = 0;       // the camera flash shows until this time
    this.mouseDownAt = null;   // where the mouse button went down
    this.headPosition = new THREE.Vector3();
    this.headForward = new THREE.Vector3();
    this.handPosition = new THREE.Vector3();
    this.handForward = new THREE.Vector3();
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
    const view = new THREE.Mesh(shape, makeOnTopMaterial(this.renderTarget.texture));
    const overlay = new THREE.Mesh(shape, makeOnTopMaterial(this.overlayTexture));
    view.renderOrder = 1000;      // draw after everything else...
    overlay.renderOrder = 1001;   // ...and the frame after the view
    this.lensRoot = new THREE.Group();
    this.lensRoot.add(view, overlay);
    this.lensRoot.position.set(0, 0, -LENS_DISTANCE);
    this.lensRoot.visible = false;
    this.lensIsAttached = false;
  },

  listenToControllers() {
    this.hands = [document.querySelector("#left-hand"), document.querySelector("#right-hand")];
    this.rightHand = this.hands[1];
    this.rightHand.addEventListener("thumbstickmoved", (event) => {
      this.stickY = Math.abs(event.detail.y) < 0.15 ? 0 : event.detail.y;   // ignore tiny wiggles
    });
    for (const hand of this.hands) {
      hand.addEventListener("triggerdown", () => {
        if (this.isOpen) this.snap(hand);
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
    });
    window.addEventListener("wheel", (event) => {
      if (!this.isOpen) return;
      event.preventDefault();
      this.setZoom(this.zoom * Math.exp(-event.deltaY * 0.0015));
    }, { passive: false });
    window.addEventListener("mousedown", (event) => {
      if (event.button === 0) this.mouseDownAt = { x: event.clientX, y: event.clientY };
    });
    window.addEventListener("mousemove", (event) => this.dragToAim(event));
    window.addEventListener("mouseup", (event) => this.clickToSnap(event));
  },

  // ---------- Every frame ----------

  tick(time, timeDelta) {
    const seconds = Math.min(timeDelta / 1000, 0.1);
    this.attachLensToHead();
    const shouldBeOpen = this.openedByMouse || this.handsAreUp();
    if (shouldBeOpen !== this.isOpen) this.setOpen(shouldBeOpen);
    if (!this.isOpen) return;
    this.setZoom(this.zoom * Math.exp(-this.stickY * CONFIG.zoomSpeed * seconds));
    this.aimTelephoto(seconds);
    this.renderTelephoto();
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
    this.message = null;
    this.overlayKey = "";
    this.el.sceneEl.emit(open ? "binoculars-opened" : "binoculars-closed");
  },

  setZoom(zoom) {
    this.zoom = Math.min(CONFIG.maxZoom, Math.max(CONFIG.minZoom, zoom));
  },

  // ---------- Hands up like binoculars? ----------

  handsAreUp() {
    if (!this.el.sceneEl.is("vr-mode")) return false;
    const headCamera = this.el.getObject3D("camera");
    headCamera.getWorldPosition(this.headPosition);
    headCamera.getWorldDirection(this.headForward);
    // Once open, let the hands drift a little farther before closing.
    const reach = this.isOpen ? CONFIG.binocularReach * 1.25 : CONFIG.binocularReach;
    return this.hands.every((hand) => this.handIsAtEye(hand, reach));
  },

  handIsAtEye(hand, reach) {
    const controls = hand.components["tracked-controls"];
    if (!controls || !controls.controller) return false;   // controller not awake
    hand.object3D.getWorldPosition(this.handPosition);
    const headToHand = this.handPosition.sub(this.headPosition);
    if (headToHand.length() > reach) return false;            // too far from your face
    if (headToHand.dot(this.headForward) < -0.03) return false; // beside or behind your head
    hand.object3D.getWorldDirection(this.handForward).negate();
    return this.handForward.dot(this.headForward) > CONFIG.binocularAim;   // pointing forward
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

  // ---------- Messages from the game ----------

  setFraming(framing) {
    this.framing = framing;
  },

  showMessage(text, color, flash) {
    this.message = { text, color, until: performance.now() + MESSAGE_MS };
    this.flashUntil = flash ? performance.now() + FLASH_MS : 0;
  },

  snap(handEl) {
    this.el.sceneEl.emit("binocular-snap", { handEl: handEl });
  },

  // Only redraw the frame picture when something on it changed.
  drawOverlay() {
    const now = performance.now();
    const verdict = judgeFraming(this.framing);
    const message = this.message && now < this.message.until ? this.message : null;
    const flash = now < this.flashUntil;
    const key = [this.zoom.toFixed(1), verdict.text, verdict.ready, message && message.text, flash].join("|");
    if (key === this.overlayKey) return;
    this.overlayKey = key;
    paintBinocularOverlay(this.overlayCanvas.getContext("2d"), {
      zoom: this.zoom, verdict: verdict, message: message, flash: flash,
    });
    this.overlayTexture.needsUpdate = true;
  },

  // ---------- Computer controls ----------

  toggleMouseBinoculars() {
    if (this.el.sceneEl.is("vr-mode")) return;   // in VR, use your hands
    this.openedByMouse = !this.openedByMouse;
    // While open, we turn the view ourselves, more slowly when zoomed in.
    this.el.setAttribute("look-controls", "mouseEnabled", !this.openedByMouse);
  },

  dragToAim(event) {
    if (!this.openedByMouse || !(event.buttons & 1)) return;
    const look = this.el.components["look-controls"];
    const turn = CONFIG.mouseAimSpeed / this.zoom;
    look.yawObject.rotation.y -= event.movementX * turn;
    const pitch = look.pitchObject.rotation.x - event.movementY * turn;
    look.pitchObject.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch));
  },

  // A click (not a drag) takes a photo.
  clickToSnap(event) {
    if (event.button !== 0 || !this.openedByMouse || !this.mouseDownAt) return;
    const moved = Math.hypot(event.clientX - this.mouseDownAt.x, event.clientY - this.mouseDownAt.y);
    if (moved < 6) this.snap(null);
  },
});

// A see-through material that always draws on top, so trees never poke through the lens.
function makeOnTopMaterial(texture) {
  return new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false,
  });
}

// ---------- Drawing the binocular frame ----------

function paintBinocularOverlay(ctx, state) {
  const w = OVERLAY_WIDTH, h = OVERLAY_HEIGHT;
  const color = state.verdict.ready ? READY_COLOR : WAITING_COLOR;
  ctx.clearRect(0, 0, w, h);
  paintLensMask(ctx, w, h, state.flash);
  paintFramingBox(ctx, w, h, color);
  paintLensText(ctx, w, h, state, color);
}

// Dark everywhere except two round lenses.
function paintLensMask(ctx, w, h, flash) {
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
  if (flash) {                                        // camera flash
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillRect(0, 0, w, h);
  }
}

// Four corner brackets and a small cross in the middle.
function paintFramingBox(ctx, w, h, color) {
  const boxWidth = w * CONFIG.frameSize, boxHeight = h * CONFIG.frameSize;
  const left = (w - boxWidth) / 2, top = (h - boxHeight) / 2;
  const arm = boxHeight * 0.22;
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[left, top, 1, 1], [left + boxWidth, top, -1, 1],
    [left, top + boxHeight, 1, -1], [left + boxWidth, top + boxHeight, -1, -1]]) {
    ctx.moveTo(x + dx * arm, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * arm);
  }
  ctx.moveTo(w / 2 - 14, h / 2); ctx.lineTo(w / 2 + 14, h / 2);
  ctx.moveTo(w / 2, h / 2 - 14); ctx.lineTo(w / 2, h / 2 + 14);
  ctx.stroke();
}

function paintLensText(ctx, w, h, state, verdictColor) {
  ctx.textAlign = "center";
  ctx.font = "bold 34px system-ui, sans-serif";
  ctx.fillStyle = verdictColor;
  ctx.fillText(state.verdict.text, w / 2, h - 110);
  ctx.fillStyle = WAITING_COLOR;
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(state.zoom.toFixed(1) + "x", w / 2, h - 66);
  if (state.message) {
    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(w * 0.18, 70, w * 0.64, 62);
    ctx.fillStyle = state.message.color;
    ctx.fillText(state.message.text, w / 2, 116);
  }
}
