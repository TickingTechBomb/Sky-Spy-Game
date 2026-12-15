// ============================================================
// SKY CONTROLS: setting north and fading between your room and the sky.
//
// Set north (calibrate):
//   Left thumbstick press (C on a keyboard) starts and stops.
//   Hold a trigger and sweep sideways to turn the dome (drag the mouse).
//   Flick the left thumbstick sideways: 1 degree. Right thumbstick: 5 degrees.
//   (Arrow keys: 1 degree. Shift + arrow: 5 degrees.)
//   A (Enter) says "North is set."
//
// Reality to Sky:
//   Push the left thumbstick up for more sky, down for more room ([ and ]).
//   X steps through Passthrough, X-ray and Night (keys 1, 2, 3).
//   B (P) jumps straight back to passthrough, to see your room.
//
// Rough north is fine: about 5 degrees off still puts rings near the planes.
// ============================================================

const SKY_PRESETS = [
  { name: "Passthrough", level: 0 },
  { name: "X-ray", level: CONFIG.xraySkyLevel },
  { name: "Night", level: 1 },
];
const FLICK_ON = 0.7;            // a thumbstick pushed past this counts as a flick
const FLICK_RESET = 0.3;         // it must come back inside this before the next flick
const STICK_DEAD_ZONE_SKY = 0.2; // ignore small up and down wiggles
const MOUSE_DEGREES_PER_PIXEL = 0.2;
const HUD_REFRESH_MS = 250;

// True while the player is setting north. Pointers check this before picking planes.
function skyIsCalibrating() {
  const controls = document.querySelector("a-scene").components["sky-controls"];
  return Boolean(controls && controls.calibrating);
}

AFRAME.registerComponent("sky-controls", {
  init() {
    this.calibrating = false;
    this.dragHand = null;          // the controller sweeping the dome, if any
    this.dragStartTurn = 0;        // north setting when the sweep began
    this.dragStartAim = 0;         // which way the controller pointed when the sweep began
    this.northTurn = PlayerLocation.northTurn();
    this.stickY = 0;
    this.flickReady = { left: true, right: true };
    this.direction = new THREE.Vector3();
    this.frameCounter = new FrameCounter();
    this.hud = new HandHud();
    this.listenToControllers();
    this.listenToMouseAndKeys();
    this.el.addEventListener("enter-vr", () => {
      if (!PlayerLocation.hasNorth()) this.startCalibrating();   // first time: set north first
    });
    this.el.addEventListener("exit-vr", () => this.cancelCalibrating());   // left the headset mid-way
  },

  dome() {
    return document.querySelector("#sky-dome").components["sky-dome"];
  },

  // ---------- Listening ----------

  listenToControllers() {
    const left = document.querySelector("#left-hand");
    const right = document.querySelector("#right-hand");
    left.addEventListener("thumbstickdown", () => this.toggleCalibrating());
    left.addEventListener("xbuttondown", () => this.nextPreset());
    right.addEventListener("bbuttondown", () => this.setLevel(0));
    right.addEventListener("abuttondown", () => this.finishCalibrating());
    left.addEventListener("thumbstickmoved", (event) => this.onStick("left", event.detail));
    right.addEventListener("thumbstickmoved", (event) => this.onStick("right", event.detail));
    for (const hand of [left, right]) {
      hand.addEventListener("triggerdown", () => this.startSweep(hand));
      hand.addEventListener("triggerup", () => this.endSweep(hand));
    }
  },

  listenToMouseAndKeys() {
    window.addEventListener("keydown", (event) => this.onKey(event));
    window.addEventListener("mousemove", (event) => {
      if (this.calibrating && event.buttons === 1) this.turnNorthBy(-event.movementX * MOUSE_DEGREES_PER_PIXEL);
    });
  },

  onKey(event) {
    const step = event.shiftKey ? 5 : 1;
    const key = event.key.toLowerCase();
    if (key === "c") this.toggleCalibrating();
    if (key === "enter") this.finishCalibrating();
    if (key === "p") this.setLevel(0);
    if (key === "[") this.setLevel(this.dome().level - 0.1);
    if (key === "]") this.setLevel(this.dome().level + 0.1);
    if (["1", "2", "3"].includes(key)) this.setLevel(SKY_PRESETS[Number(key) - 1].level);
    if (!this.calibrating) return;
    if (key === "arrowleft") this.turnNorthBy(step);    // the dome turns left
    if (key === "arrowright") this.turnNorthBy(-step);  // the dome turns right
  },

  // Up and down fade the sky. While calibrating, a sideways flick nudges north.
  onStick(side, stick) {
    if (side === "left") this.stickY = Math.abs(stick.y) < STICK_DEAD_ZONE_SKY ? 0 : stick.y;
    if (Math.abs(stick.x) < FLICK_RESET) this.flickReady[side] = true;
    if (!this.calibrating || !this.flickReady[side] || Math.abs(stick.x) < FLICK_ON) return;
    this.flickReady[side] = false;
    const step = side === "left" ? 1 : 5;
    this.turnNorthBy(stick.x > 0 ? -step : step);   // push right: the dome turns right
  },

  // ---------- Setting north ----------

  toggleCalibrating() {
    if (this.calibrating) this.finishCalibrating();
    else this.startCalibrating();
  },

  startCalibrating() {
    if (binocularsAreOpen()) return;
    this.calibrating = true;
    this.northTurn = PlayerLocation.northTurn();
    this.el.emit("info-close");
    this.setMouseLook(false);
    this.dome().setCalibrating(true);
  },

  finishCalibrating() {
    if (!this.calibrating) return;
    this.calibrating = false;
    this.dragHand = null;
    this.setMouseLook(true);
    this.dome().setCalibrating(false);
    PlayerLocation.saveNorthTurn(this.northTurn);
    SavedPlaces.updateNorth(PlayerLocation.placeName(), this.northTurn);   // this place remembers it
    this.el.emit("north-changed");   // real planes move to match
    Effects.vibrate(document.querySelector("#right-hand"), 0.6, 80);
  },

  // Stop setting north without saving: north goes back to the saved setting.
  cancelCalibrating() {
    if (!this.calibrating) return;
    this.calibrating = false;
    this.dragHand = null;
    this.setMouseLook(true);
    this.dome().setCalibrating(false);
    this.showTurn(PlayerLocation.northTurn());
  },

  // On a computer, dragging normally looks around. While calibrating it turns the dome.
  setMouseLook(isOn) {
    document.querySelector("#head").setAttribute("look-controls", "enabled", isOn);
  },

  turnNorthBy(degrees) {
    this.showTurn(this.northTurn + degrees);
  },

  showTurn(degrees) {
    this.northTurn = wrapDegrees(degrees);
    this.dome().showNorth(this.northTurn);
  },

  // Hold the trigger and sweep: the dome follows the controller around.
  startSweep(hand) {
    if (!this.calibrating || !this.readAim(hand)) return;
    this.dragHand = hand;
    this.dragStartTurn = this.northTurn;
    this.dragStartAim = turnOfDirection(this.direction);
  },

  endSweep(hand) {
    if (this.dragHand === hand) this.dragHand = null;
  },

  followSweep() {
    if (!this.dragHand || !this.readAim(this.dragHand)) return;
    const moved = wrapDegrees(turnOfDirection(this.direction) - this.dragStartAim);
    this.showTurn(this.dragStartTurn + moved);
  },

  // Which way a controller points. Gives back false if it is not awake.
  readAim(hand) {
    const raycaster = hand.components.raycaster;
    if (!raycaster || !hand.components["tracked-controls"]) return false;
    raycaster.updateOriginDirection();
    this.direction.copy(raycaster.raycaster.ray.direction);
    return true;
  },

  // ---------- Reality to Sky ----------

  setLevel(level) {
    const dome = this.dome();
    dome.setLevel(level);
    SkyLevel.save(dome.level);
  },

  // Passthrough -> X-ray -> Night -> back to Passthrough.
  nextPreset() {
    const level = this.dome().level;
    const next = SKY_PRESETS.find((preset) => preset.level > level + 0.01) || SKY_PRESETS[0];
    this.setLevel(next.level);
  },

  // The preset the sky is on now, or undefined if the thumbstick left it in between.
  currentPreset() {
    const level = this.dome().level;
    return SKY_PRESETS.find((preset) => Math.abs(preset.level - level) < 0.02);
  },

  currentPresetLevel() {
    const preset = this.currentPreset();
    return preset ? preset.level : null;
  },

  presetName() {
    const level = this.dome().level;
    const match = this.currentPreset();
    if (!match) return `Sky ${Math.round(level * 100)}%`;
    // VR has no passthrough: level 0 shows the pretend airfield instead of your room.
    if (match.level === 0 && !this.el.is("ar-mode")) return "Day world (use AR to see your room)";
    return match.name;
  },

  // ---------- Every frame ----------

  tick(time, timeDelta) {
    const seconds = Math.min(timeDelta / 1000, 0.1);
    this.followSweep();
    if (this.stickY !== 0) this.setLevel(this.dome().level - this.stickY * CONFIG.skyFadeSpeed * seconds);   // up is negative
    this.frameCounter.count(time);
    if (time - (this.hudShownAt || 0) > HUD_REFRESH_MS) {
      this.hudShownAt = time;
      this.hud.show(this.hudLines());
    }
  },

  hudLines() {
    const lines = [];
    if (this.calibrating) {
      lines.push("SETTING NORTH: hold trigger and sweep the N line to north.");
      lines.push("Stick flick: 1 or 5 degrees.  A: north is set.");
    }
    const recenter = this.el.components["recenter-watch"];
    const recenterNote = recenter ? recenter.currentNote() : "";
    if (recenterNote) lines.push(recenterNote);
    lines.push(`${this.presetName()}   (stick up/down, X, B)`);
    lines.push(SkyView.hudText());
    const game = this.el.components["sky-spy-game"];
    if (game && game.planeSource.getStatus) lines.push(game.planeSource.getStatus());
    if (game && game.planeSource.getDataLines) lines.push(...game.planeSource.getDataLines());
    if (CONFIG.showFrameRate) lines.push(this.frameCounter.text());
    return lines;
  },
});

// Counts frames to show the frame rate and how long each frame takes.
class FrameCounter {
  constructor() {
    this.frames = 0;
    this.startedAt = 0;
    this.fps = 0;
  }

  count(time) {
    if (!this.startedAt) this.startedAt = time;   // the first frame starts the clock
    this.frames++;
    const elapsed = time - this.startedAt;
    if (elapsed < 1000) return;
    this.fps = this.frames * 1000 / elapsed;
    this.frames = 0;
    this.startedAt = time;
  }

  text() {
    if (!this.fps) return "Frame rate: measuring...";
    return `${Math.round(this.fps)} fps  (${(1000 / this.fps).toFixed(1)} ms a frame)`;
  }
}

// Small text above the left controller in the headset, and in the corner on a computer.
class HandHud {
  constructor() {
    this.shown = "";
    this.text = document.createElement("a-text");
    this.text.setAttribute("position", "0 0.06 -0.05");
    this.text.setAttribute("rotation", "-50 0 0");
    this.text.setAttribute("width", "0.32");
    this.text.setAttribute("align", "center");
    this.text.setAttribute("color", "#e8f6ff");
    document.querySelector("#left-hand").appendChild(this.text);
    this.corner = document.querySelector("#hud");
  }

  show(lines) {
    const words = lines.join("\n");
    if (words === this.shown) return;
    this.shown = words;
    this.text.setAttribute("value", words);
    if (this.corner) this.corner.textContent = words;
  }
}
