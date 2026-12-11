// ============================================================
// PLANE DRAWING: our own side-view drawing of a plane type, drawn with
// simple shapes on a canvas. Used for the picture in the info panel.
// ============================================================

function drawRoundedBox(ctx, x, y, w, h, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

// Shrink the font until the text fits the space.
function fitText(ctx, text, maxWidth, startSize, weight) {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    size -= 2;
  } while (ctx.measureText(text).width > maxWidth && size > 12);
}

// A sky-blue box with our own side-view drawing of the plane.
function drawPictureBox(ctx, picture, x, y, w, h) {
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, "#3f9be8");
  sky.addColorStop(1, "#cfe6f7");
  drawRoundedBox(ctx, x, y, w, h, 18, sky);
  const plane = { ctx, picture, shape: picture.shape, cx: x + w / 2, cy: y + h * 0.52, len: w * 0.82 };
  plane.r = plane.len * 0.075;
  // Draw back to front: tail, extras, body, then the near wing and engine on top.
  drawSideTail(plane);
  drawSideExtras(plane);
  drawSideBody(plane);
  drawSideWing(plane);
  drawSideEngine(plane);
}

function drawSideBody(plane) {
  const { ctx, cx, cy, len, r, picture } = plane;
  drawRoundedBox(ctx, cx - len / 2, cy - r, len, r * 2, r, picture.bodyColor);
  if (plane.shape.extra === "pointy") {     // Concorde nose
    ctx.beginPath();
    ctx.moveTo(cx + len / 2 - r, cy - r);
    ctx.lineTo(cx + len / 2 + len * 0.1, cy + r * 0.3);
    ctx.lineTo(cx + len / 2 - r, cy + r);
    ctx.fill();
  }
  ctx.fillStyle = picture.color;            // airline stripe
  ctx.fillRect(cx - len / 2 + r, cy + r * 0.1, len - r * 2, r * 0.35);
  ctx.fillStyle = "#1d2a36";                // windows
  for (let wx = cx - len * 0.35; wx < cx + len * 0.38; wx += r * 0.7) {
    ctx.fillRect(wx, cy - r * 0.45, r * 0.3, r * 0.3);
  }
  ctx.fillRect(cx + len / 2 - r * 1.1, cy - r * 0.55, r * 0.6, r * 0.35);   // cockpit
}

function drawSideTail(plane) {
  const { ctx, cx, cy, len, r, picture } = plane;
  const back = cx - len / 2;
  ctx.fillStyle = picture.color;
  ctx.beginPath();
  ctx.moveTo(back + len * 0.16, cy - r);
  ctx.lineTo(back + len * 0.01, cy - r - len * 0.2);
  ctx.lineTo(back + len * 0.08, cy - r - len * 0.2);
  ctx.lineTo(back + len * 0.26, cy - r);
  ctx.fill();
}

// Where the wing sits: on top of the body for "high" wings, low for the rest.
function sideWingY(plane) {
  return plane.shape.wing === "high" ? plane.cy - plane.r * 0.95 : plane.cy + plane.r * 0.55;
}

function drawSideWing(plane) {
  const { ctx, cx, cy, len, r, shape } = plane;
  ctx.fillStyle = "#9eaab5";
  ctx.beginPath();
  if (shape.wing === "delta") {
    ctx.moveTo(cx + len * 0.15, cy + r * 0.5);
    ctx.lineTo(cx - len * 0.38, cy + r * 1.0);
    ctx.lineTo(cx - len * 0.38, cy + r * 0.3);
  } else {
    ctx.ellipse(cx, sideWingY(plane), len * 0.16, r * 0.32, 0, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawSideEngine(plane) {
  const { ctx, cx, cy, len, r, shape, picture } = plane;
  if (shape.engines === 0) return;
  let engineX = cx + len * 0.02;            // under the wing
  let engineY = sideWingY(plane) + r * 0.35;
  if (shape.engineSpot === "rear") {        // on the back of the body
    engineX = cx - len * 0.36;
    engineY = cy - r * 1.3;
  } else if (shape.wing === "delta") {      // Concorde: far back under the wing
    engineX = cx - len * 0.3;
    engineY = cy + r * 0.9;
  }
  drawRoundedBox(ctx, engineX, engineY, len * 0.13, r * 0.9, r * 0.4, picture.color);
}

function drawSideExtras(plane) {
  const { ctx, cx, cy, len, r, shape, picture } = plane;
  ctx.fillStyle = picture.bodyColor;
  ctx.beginPath();
  if (shape.extra === "hump") ctx.ellipse(cx + len * 0.27, cy - r * 0.7, len * 0.17, r * 0.85, 0, Math.PI, Math.PI * 2);
  if (shape.extra === "tall") ctx.ellipse(cx + len * 0.02, cy - r * 0.6, len * 0.4, r * 1.1, 0, Math.PI, Math.PI * 2);
  if (shape.extra === "bulge") ctx.ellipse(cx + len * 0.02, cy - r * 0.6, len * 0.42, r * 2.2, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (shape.extra === "prop") {
    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(cx + len / 2 + 2, cy - r * 1.6, r * 0.25, r * 3.2);
  }
}
