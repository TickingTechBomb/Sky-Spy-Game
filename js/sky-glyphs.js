// ============================================================
// SKY GLYPHS: the glowing plane shapes and their name labels.
// We do not show planes at their real size: a jet 10 km away would be
// a dot. Each plane gets a bright shape that is always easy to see.
//
//   Shape = kind of plane (big jet, jet, regional, propeller, small, helicopter).
//   Color = altitude: mint low, cyan, blue, lavender high.
//   Amber = the plane you picked. Green = the plane you point at.
// ============================================================

const GLYPH_SIZE = 0.05;          // glyph width compared to its distance (about 3 degrees)
const LABEL_SIZE = 0.09;          // label width compared to its distance
const GLYPH_PIXELS = 128;
const SELECTED_COLOR = "#ffb020"; // warm amber: only for the plane you picked

// Bigger shapes for bigger planes.
const GLYPH_SCALE = { widebody: 1.3, narrowbody: 1.0, regional: 0.85, turboprop: 0.85, ga: 0.7, helicopter: 0.7, unknown: 0.75 };

// Altitude colors, lowest first. A plane uses the first band it is under.
const ALTITUDE_COLORS = [
  { underFt: 3000, color: "#9bffcf" },     // mint: very low
  { underFt: 10000, color: "#5ff0ff" },    // cyan
  { underFt: 25000, color: "#6fb8ff" },    // blue
  { underFt: Infinity, color: "#c3a6ff" }, // lavender: cruising high
];

function altitudeColor(altitudeFt) {
  return ALTITUDE_COLORS.find((band) => altitudeFt < band.underFt).color;
}

// ---------- Drawing the shapes (once each, then shared) ----------

const glyphTextures = {};

function glyphTexture(kind) {
  if (!glyphTextures[kind]) glyphTextures[kind] = new THREE.CanvasTexture(drawGlyph(kind));
  return glyphTextures[kind];
}

// White shape with a soft glow, nose pointing up. The sprite color tints it.
function drawGlyph(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GLYPH_PIXELS;
  const ctx = canvas.getContext("2d");
  ctx.translate(GLYPH_PIXELS / 2, GLYPH_PIXELS / 2);
  ctx.fillStyle = ctx.strokeStyle = "#ffffff";
  ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
  ctx.shadowBlur = 10;
  ctx.lineCap = ctx.lineJoin = "round";
  if (kind === "helicopter") drawHelicopter(ctx);
  else if (kind === "unknown") drawDiamond(ctx);
  else drawPlaneShape(ctx, PLANE_SHAPES[kind]);
  return canvas;
}

// span = wing width, sweep = how far the wing tips sit back, body = length.
const PLANE_SHAPES = {
  widebody: { span: 54, sweep: 18, body: 56, chord: 12, tail: 20 },
  narrowbody: { span: 44, sweep: 14, body: 46, chord: 10, tail: 16 },
  regional: { span: 38, sweep: 10, body: 42, chord: 9, tail: 15 },
  turboprop: { span: 42, sweep: 0, body: 38, chord: 9, tail: 14 },
  ga: { span: 40, sweep: 0, body: 30, chord: 8, tail: 12 },
};

function drawPlaneShape(ctx, s) {
  const half = s.body / 2;
  ctx.lineWidth = 9;   // the body
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(0, half);
  ctx.stroke();
  drawWing(ctx, s.span, s.sweep, -half * 0.25, s.chord);   // main wing
  drawWing(ctx, s.tail, s.sweep * 0.5, half * 0.8, s.chord * 0.6);   // tail wing
}

// A wing: a flat shape from the body out to both tips, swept back.
function drawWing(ctx, span, sweep, y, chord) {
  ctx.beginPath();
  ctx.moveTo(-span, y + sweep);
  ctx.lineTo(0, y - chord * 0.2);
  ctx.lineTo(span, y + sweep);
  ctx.lineTo(span, y + sweep + chord * 0.45);
  ctx.lineTo(0, y + chord);
  ctx.lineTo(-span, y + sweep + chord * 0.45);
  ctx.closePath();
  ctx.fill();
}

function drawHelicopter(ctx) {
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-34, -34); ctx.lineTo(34, 34);   // rotor blades
  ctx.moveTo(34, -34); ctx.lineTo(-34, 34);
  ctx.moveTo(0, 0); ctx.lineTo(0, 44);        // tail boom
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -4, 12, 18, 0, 0, Math.PI * 2);   // cabin
  ctx.fill();
}

function drawDiamond(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(22, 0); ctx.lineTo(0, 30); ctx.lineTo(-22, 0);
  ctx.closePath();
  ctx.fill();
}

// ---------- The glyph sprite ----------

function makeGlyph(kind) {
  const glyph = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glyphTexture(kind), transparent: true, depthTest: false, depthWrite: false, fog: false,
  }));
  glyph.renderOrder = 900;   // on top of the dome and the paths
  glyph.layers.set(MARKER_LAYER);   // the binoculars do not film it
  return glyph;
}

// Turn the glyph so its nose points the way the plane flies, as you see it.
// position: the plane in the sky. facing: its direction of flight.
// Gives back the sprite turn in radians (0 = nose up on your screen).
function glyphTurn(position, facing) {
  const look = new THREE.Vector3(position.x, position.y, position.z).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  // "Up" on your screen when you look at the plane. Straight overhead, use north instead.
  const screenUp = up.clone().addScaledVector(look, -up.dot(look));
  if (screenUp.lengthSq() < 1e-6) screenUp.set(0, 0, -1).addScaledVector(look, look.z);
  screenUp.normalize();
  const screenRight = new THREE.Vector3().crossVectors(look, screenUp);
  const fly = new THREE.Vector3(facing.x, facing.y, facing.z);
  return Math.atan2(fly.dot(screenUp), fly.dot(screenRight)) - Math.PI / 2;
}

// ---------- Labels ----------

const LABEL_WIDTH = 256, LABEL_HEIGHT = 96;

// The label's lines of text. density: "minimal", "normal" or "detailed".
function labelLines(plane, density) {
  const facts = plane.traffic || {};
  const name = facts.callsign || plane.tailNumber;
  if (density === "minimal") return [name];
  const lines = [`${name}  ${facts.typeCode || ""}`.trim(), altitudeText(facts)];
  if (density === "detailed") {
    const speed = `${Math.round(facts.speedKnots || 0)} kt`;
    lines.push(facts.destination ? `${speed}  to ${facts.destination}` : speed);
  }
  return lines;
}

// "FL350" above 18,000 feet, like pilots say. Arrows show climbing or descending.
function altitudeText(facts) {
  const feet = facts.altitudeFt || 0;
  const height = feet >= 18000 ? "FL" + Math.round(feet / 100) : Math.round(feet / 100) * 100 + " ft";
  if (facts.climbFtPerMin > 300) return height + " ▲";
  if (facts.climbFtPerMin < -300) return height + " ▼";
  return height;
}

function makeLabel() {
  const canvas = document.createElement("canvas");
  canvas.width = LABEL_WIDTH;
  canvas.height = LABEL_HEIGHT;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false, depthWrite: false, fog: false,
  }));
  label.center.set(0.5, 1.9);    // hang the label just below the glyph
  label.renderOrder = 901;
  label.layers.set(MARKER_LAYER);
  label.canvas = canvas;
  label.shownText = "";
  return label;
}

// Redraw the label only when its words change.
function paintLabel(label, lines, color) {
  const key = lines.join("|") + color;
  if (key === label.shownText) return;
  label.shownText = key;
  const ctx = label.canvas.getContext("2d");
  ctx.clearRect(0, 0, LABEL_WIDTH, LABEL_HEIGHT);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  lines.forEach((line, index) => {
    ctx.font = index === 0 ? "bold 28px system-ui, sans-serif" : "24px system-ui, sans-serif";
    const y = 28 + index * 30;
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0, 10, 30, 0.85)";   // dark outline: readable over a bright room
    ctx.strokeText(line, LABEL_WIDTH / 2, y);
    ctx.fillStyle = index === 0 ? color : "#e8f6ff";
    ctx.fillText(line, LABEL_WIDTH / 2, y);
  });
  label.material.map.needsUpdate = true;
}
