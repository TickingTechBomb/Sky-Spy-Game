// ============================================================
// SETTINGS PANEL: a card with big buttons, in front of you.
// Left grip (O on a keyboard) opens and closes it.
// Point at a button and pull the trigger (click on a computer).
// Pulling the trigger away from the card closes it.
//
// Rows: Paths, Nearby distance, Labels, Units and Sky.
// Every choice is saved on this device (see js/sky-view.js).
// ============================================================

const SETTINGS_PIXELS_WIDE = 1024;
const SETTINGS_PIXELS_TALL = 640;
const SETTINGS_WIDTH = 1.0;      // meters
const SETTINGS_HEIGHT = SETTINGS_WIDTH * SETTINGS_PIXELS_TALL / SETTINGS_PIXELS_WIDE;
const SETTINGS_DISTANCE = 1.1;   // meters in front of you
const SETTINGS_DROP = 0.15;      // meters below eye height, so it sits comfortably
const ROW_TOP = 104;             // pixels from the top to the first row of buttons
const ROW_GAP = 84;              // pixels from one row to the next
const BUTTON_LEFT = 230;         // pixels from the left edge to the first button
const BUTTON_GAP = 12;
const BUTTON_HEIGHT = 62;
const SETTINGS_ON_COLOR = "#ffb020";      // the choice that is on (the same amber as a picked plane)
const SETTINGS_BUTTON_COLOR = "#24476b";
const SETTINGS_HOVER_COLOR = "#3a6c9e";

// The settings panel, if it is open. Pointers check this first.
function openSettingsPanel() {
  const panel = document.querySelector("a-scene").components["settings-panel"];
  return panel && panel.isOpen ? panel : null;
}

// Each row: its name, its choices, which one is on, and what picking one does.
function settingsRows() {
  const sky = document.querySelector("a-scene").components["sky-controls"];
  return [
    choiceRow("Paths", PATH_MODES.map((mode) => [capitalize(mode), mode]), SkyView.pathMode, (mode) => SkyView.setPathMode(mode)),
    choiceRow("Nearby", NEARBY_MILES_CHOICES.map((miles) => [distanceText(Number(miles)), Number(miles)]), SkyView.nearbyMiles, (miles) => SkyView.setNearbyMiles(miles)),
    choiceRow("Labels", LABEL_DENSITIES.map((density) => [capitalize(density), density]), SkyView.labelDensity, (density) => SkyView.setLabelDensity(density)),
    choiceRow("Units", [["Feet, mph", "imperial"], ["Meters, km/h", "metric"]], SkyView.units, (units) => SkyView.setUnits(units)),
    choiceRow("Sky", SKY_PRESETS.map((preset) => [preset.name, preset.level]), sky.currentPresetLevel(), (level) => sky.setLevel(level)),
  ];
}

// choices: a list of [words on the button, value].
function choiceRow(name, choices, current, pick) {
  return { name, choices: choices.map(([label, value]) => ({ label, value })), current, pick };
}

// Where each button sits on the card, in pixels.
function settingsButtons(rows) {
  const buttons = [];
  rows.forEach((row, rowIndex) => {
    const count = row.choices.length;
    const width = (SETTINGS_PIXELS_WIDE - BUTTON_LEFT - 32 - BUTTON_GAP * (count - 1)) / count;
    row.choices.forEach((choice, index) => {
      const x = BUTTON_LEFT + index * (width + BUTTON_GAP);
      const y = ROW_TOP + rowIndex * ROW_GAP;
      buttons.push({ row, choice, x, y, w: width, h: BUTTON_HEIGHT, id: `${row.name}:${choice.value}` });
    });
  });
  return buttons;
}

AFRAME.registerComponent("settings-panel", {
  init() {
    this.isOpen = false;
    this.hoverByPointer = new Map();   // which button each pointer is over
    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.set(MARKER_LAYER);   // the card lives on the marker layer
    this.makeCard();
    document.querySelector("#left-hand").addEventListener("gripdown", () => this.toggle());
    window.addEventListener("keydown", (event) => {
      if (event.key.toLowerCase() === "o") this.toggle();
    });
    this.el.addEventListener("exit-vr", () => this.close());
  },

  makeCard() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = SETTINGS_PIXELS_WIDE;
    this.canvas.height = SETTINGS_PIXELS_TALL;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(SETTINGS_WIDTH, SETTINGS_HEIGHT), onTopMaterial({ map: this.texture }));
    this.card.renderOrder = 960;
    this.card.layers.set(MARKER_LAYER);   // the binocular camera does not film it
    this.card.visible = false;
    this.el.sceneEl.object3D.add(this.card);
  },

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  },

  open() {
    if (skyIsCalibrating() || binocularsAreOpen()) return;
    this.el.emit("info-close");   // one card at a time
    this.placeInFront();
    this.isOpen = this.card.visible = true;
    this.el.sceneEl.camera.layers.enable(MARKER_LAYER);
    this.repaint();
    Effects.playPick();
  },

  close() {
    if (!this.isOpen) return;
    this.isOpen = this.card.visible = false;
    this.hoverByPointer.clear();
    Effects.playClose();
  },

  // In front of you, level with the floor, a little below your eyes, facing you.
  placeInFront() {
    const head = this.el.sceneEl.camera.getWorldPosition(new THREE.Vector3());
    const forward = this.el.sceneEl.camera.getWorldDirection(new THREE.Vector3());
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);   // looking straight up or down
    forward.normalize();
    this.card.position.copy(head).addScaledVector(forward, SETTINGS_DISTANCE);
    this.card.position.y -= SETTINGS_DROP;
    this.card.lookAt(head);
  },

  // Where a pointer's ray meets the card: { point, button } or null.
  hitTest(origin, direction) {
    this.raycaster.set(origin, direction);
    const hit = this.raycaster.intersectObject(this.card)[0];
    if (!hit || !hit.uv) return null;
    const x = hit.uv.x * SETTINGS_PIXELS_WIDE;
    const y = (1 - hit.uv.y) * SETTINGS_PIXELS_TALL;
    const button = settingsButtons(settingsRows()).find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    return { point: hit.point, button: button || null };
  },

  // A pointer moved. Light up the button under it. Gives back where its laser ends, or null.
  aim(pointer, origin, direction) {
    const hit = this.hitTest(origin, direction);
    this.hoverByPointer.set(pointer, hit && hit.button ? hit.button.id : null);
    this.repaint();
    return hit ? hit.point : null;
  },

  // The trigger: press the button under the ray, or close if the ray misses the card.
  click(origin, direction, handEl) {
    const hit = this.hitTest(origin, direction);
    if (!hit) {
      this.close();
      return;
    }
    if (!hit.button) return;
    hit.button.row.pick(hit.button.choice.value);
    Effects.vibrate(handEl, 0.4, 40);
    this.repaint();
  },

  // Redraw the card, but only if something on it changed.
  repaint() {
    const rows = settingsRows();
    const hovered = [...this.hoverByPointer.values()].find(Boolean) || null;
    const key = JSON.stringify([rows.map((row) => row.current), hovered, SkyView.units]);
    if (key === this.paintedKey) return;
    this.paintedKey = key;
    paintSettings(this.canvas.getContext("2d"), rows, hovered);
    this.texture.needsUpdate = true;
  },
});

// ---------- Drawing the card ----------

function paintSettings(ctx, rows, hoveredId) {
  const w = SETTINGS_PIXELS_WIDE, h = SETTINGS_PIXELS_TALL;
  ctx.clearRect(0, 0, w, h);
  drawRoundedBox(ctx, 0, 0, w, h, 32, PANEL_COLOR);
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_TEXT;
  ctx.font = "bold 40px system-ui, sans-serif";
  ctx.fillText("Settings", 32, 62);
  for (const button of settingsButtons(rows)) paintSettingsButton(ctx, button, hoveredId);
  rows.forEach((row, index) => paintRowName(ctx, row.name, ROW_TOP + index * ROW_GAP));
  paintSettingsFooter(ctx, w, h);
}

function paintRowName(ctx, name, y) {
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.fillText(name, 32, y + 42);
}

function paintSettingsButton(ctx, button, hoveredId) {
  const on = button.choice.value === button.row.current;
  drawRoundedBox(ctx, button.x, button.y, button.w, button.h, 14, settingsButtonColor(on, button.id === hoveredId));
  ctx.textAlign = "center";
  ctx.fillStyle = on ? "#1b1300" : PANEL_TEXT;
  fitText(ctx, button.choice.label, button.w - 16, 28, "bold");
  ctx.fillText(button.choice.label, button.x + button.w / 2, button.y + 41);
}

// Amber for the choice that is on, lighter blue under a pointer, plain blue otherwise.
function settingsButtonColor(isOn, isHovered) {
  if (isOn) return SETTINGS_ON_COLOR;
  if (isHovered) return SETTINGS_HOVER_COLOR;
  return SETTINGS_BUTTON_COLOR;
}

function paintSettingsFooter(ctx, w, h) {
  ctx.textAlign = "left";
  ctx.fillStyle = PANEL_SOFT_TEXT;
  ctx.font = "20px system-ui, sans-serif";
  ctx.fillText("For fun and learning only. Not for navigation or safety decisions.", 32, h - 58);
  ctx.fillText("Plane data: adsb.lol (ODbL 1.0).   Left grip or O closes.", 32, h - 26);
}
