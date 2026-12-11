// ============================================================
// CARDS: makes a collectible card for each plane you photograph,
// draws it, and shows it floating in front of the player.
// The picture is your own photo from the binoculars. No logos.
// ============================================================

const CARD_WIDTH = 512;    // card picture size, in pixels
const CARD_HEIGHT = 720;

const Cards = {
  canvas: null,
  texture: null,
  hideTimer: null,

  // Turn a photographed plane into a card.
  // capture = { framing (percent), points, coins }, photo = the photo canvas
  makeCard(plane, capture, photo) {
    return {
      id: plane.id,
      tailNumber: plane.tailNumber,
      aircraftType: plane.aircraftType,
      model: plane.model,
      airline: plane.airline,
      picture: plane.picture,
      stars: plane.stars,
      points: capture.points,
      coins: capture.coins,
      framing: capture.framing,
      photo: photo.toDataURL("image/jpeg", 0.85),   // saved with the card later
      position: { ...plane.position },
      source: plane.source,
      caughtAt: new Date().toISOString(),
      timesCaught: 1,
    };
  },

  // Draw the card and pop it up in front of the player.
  show(card, photo) {
    const cardEl = document.querySelector("#card-display");
    this.drawCard(card, photo);
    this.attachPicture(cardEl);
    placeInFrontOfPlayer(cardEl, 1.1);
    cardEl.setAttribute("visible", true);
    cardEl.emit("pop");
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => cardEl.setAttribute("visible", false), CONFIG.cardSeconds * 1000);
  },

  // The first time, connect our canvas to the card in the 3D world.
  attachPicture(cardEl) {
    if (!this.texture) {
      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      const mesh = cardEl.getObject3D("mesh");
      mesh.material.map = this.texture;
      mesh.material.needsUpdate = true;
    }
    this.texture.needsUpdate = true;   // tell the headset the picture changed
  },

  drawCard(card, photo) {
    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
      this.canvas.width = CARD_WIDTH;
      this.canvas.height = CARD_HEIGHT;
    }
    const ctx = this.canvas.getContext("2d");
    const rarity = CONFIG.rarity[card.stars];
    ctx.clearRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
    drawCardFrame(ctx, rarity.color);
    drawCardHeader(ctx, rarity.name, card.stars);
    if (photo) drawPhotoBox(ctx, photo, 36, 120, CARD_WIDTH - 72, 250);
    else drawPictureBox(ctx, card.picture, 36, 120, CARD_WIDTH - 72, 250);
    drawCardText(ctx, card);
  },
};

// Put an entity a little in front of the player's face, turned to face them.
function placeInFrontOfPlayer(el, distance) {
  const camera = document.querySelector("[camera]").getObject3D("camera");
  const eye = new THREE.Vector3();
  const forward = new THREE.Vector3();
  camera.getWorldPosition(eye);
  camera.getWorldDirection(forward);
  forward.y = 0;          // ignore looking up or down
  forward.normalize();
  const y = eye.y - 0.15;   // a little below eye level
  el.object3D.position.set(eye.x + forward.x * distance, y, eye.z + forward.z * distance);
  el.object3D.lookAt(eye.x, y, eye.z);
}

// ---------- Drawing helpers ----------

function drawRoundedBox(ctx, x, y, w, h, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function drawCardFrame(ctx, rarityColor) {
  drawRoundedBox(ctx, 0, 0, CARD_WIDTH, CARD_HEIGHT, 36, rarityColor);
  drawRoundedBox(ctx, 18, 18, CARD_WIDTH - 36, CARD_HEIGHT - 36, 24, "#f7f9fb");
}

function drawStar(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCardHeader(ctx, rarityName, stars) {
  ctx.fillStyle = CONFIG.rarity[stars].color;
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = i < stars ? 1 : 0.18;   // empty stars are faded
    drawStar(ctx, 70 + i * 52, 70, 22);
  }
  ctx.globalAlpha = 1;
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(rarityName.toUpperCase(), CARD_WIDTH - 44, 80);
}

// Shrink the font until the text fits the card.
function fitText(ctx, text, maxWidth, startSize, weight) {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    size -= 2;
  } while (ctx.measureText(text).width > maxWidth && size > 12);
}

function drawCardText(ctx, card) {
  const left = 44;
  const maxWidth = CARD_WIDTH - 88;
  ctx.textAlign = "left";
  ctx.fillStyle = "#17212b";
  fitText(ctx, card.model, maxWidth, 46, "bold");
  ctx.fillText(card.model, left, 430);
  ctx.fillStyle = "#4a5866";
  fitText(ctx, card.airline, maxWidth, 30, "600");
  ctx.fillText(card.airline, left, 476);
  ctx.font = "26px system-ui, sans-serif";
  ctx.fillText(card.aircraftType, left, 520);
  ctx.fillText("Tail number: " + card.tailNumber, left, 556);
  ctx.fillText("Framing: " + card.framing + "%", left, 592);
  ctx.fillStyle = CONFIG.rarity[card.stars].color;
  ctx.font = "bold 48px system-ui, sans-serif";
  const coinText = card.coins > 0 ? "  +" + card.coins + " coin" : "";
  ctx.fillText("+" + card.points + coinText, left, 666);
}

// Your photo, trimmed to fit the box with rounded corners.
function drawPhotoBox(ctx, photo, x, y, w, h) {
  // Cut the photo to the same shape as the box, keeping the middle.
  const scale = Math.max(w / photo.width, h / photo.height);
  const cropWidth = w / scale;
  const cropHeight = h / scale;
  const cropLeft = (photo.width - cropWidth) / 2;
  const cropTop = (photo.height - cropHeight) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.clip();
  ctx.drawImage(photo, cropLeft, cropTop, cropWidth, cropHeight, x, y, w, h);
  ctx.restore();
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
