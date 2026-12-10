// ============================================================
// BILLBOARD: the giant "Crazy Cooper's Corndogs" sign on the wall.
// Everything is drawn with code: a cartoon kid, a corndog and big letters.
// It adds a "billboard" pattern, so index.html can use:
//   painted="pattern: billboard"
// ============================================================

const BILLBOARD_COLORS = {
  background: "#ffd23f",
  stripe: "#e63b2e",
  skin: "#f7c9a2",
  hair: "#f4d35e",
  hairShadow: "#d9b23a",
  shirt: "#2f80ed",
  outline: "#3b2a1a",
};

PATTERNS.billboard = {
  width: 1024,
  height: 512,
  draw(ctx, w, h) {
    paintBillboardBackground(ctx, w, h);
    paintCartoonKid(ctx, 230, 250);
    paintCorndog(ctx, 400, 300);
    paintBillboardWords(ctx, w);
  },
};

function paintBillboardBackground(ctx, w, h) {
  ctx.fillStyle = BILLBOARD_COLORS.background;
  ctx.fillRect(0, 0, w, h);
  // Red and white stripes along the top and bottom, like a fair stand.
  for (let x = 0; x < w; x += 64) {
    ctx.fillStyle = (x / 64) % 2 === 0 ? BILLBOARD_COLORS.stripe : "#ffffff";
    ctx.fillRect(x, 0, 64, 36);
    ctx.fillRect(x, h - 36, 64, 36);
  }
}

// Fill and outline a circle or oval.
function paintOval(ctx, x, y, radiusX, radiusY, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = BILLBOARD_COLORS.outline;
  ctx.stroke();
}

// A smiling kid with blond hair. (x, y) is the middle of the face.
function paintCartoonKid(ctx, x, y) {
  const c = BILLBOARD_COLORS;
  // Shirt and neck
  ctx.fillStyle = c.shirt;
  ctx.beginPath();
  ctx.roundRect(x - 120, y + 115, 240, 200, 60);
  ctx.fill();
  ctx.fillStyle = c.skin;
  ctx.fillRect(x - 28, y + 80, 56, 50);
  // Ears and face
  paintOval(ctx, x - 108, y + 5, 24, 32, c.skin);
  paintOval(ctx, x + 108, y + 5, 24, 32, c.skin);
  paintOval(ctx, x, y, 108, 118, c.skin);
  paintKidHair(ctx, x, y);
  paintKidFace(ctx, x, y);
}

function paintKidHair(ctx, x, y) {
  const c = BILLBOARD_COLORS;
  ctx.fillStyle = c.hair;
  ctx.strokeStyle = c.outline;
  ctx.lineWidth = 5;
  ctx.beginPath();
  // A round mop of hair over the top of the head
  ctx.ellipse(x, y - 45, 122, 92, 0, Math.PI, Math.PI * 2);
  // Shaggy bangs across the forehead, from right to left
  for (let dx = 122; dx > -122; dx -= 30.5) {
    ctx.quadraticCurveTo(x + dx - 15, y - 5, x + dx - 30.5, y - 45);
  }
  ctx.fill();
  ctx.stroke();
  // A few hair strands sticking up on top
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 132);
  ctx.quadraticCurveTo(x - 10, y - 175, x + 25, y - 170);
  ctx.quadraticCurveTo(x + 5, y - 150, x + 15, y - 134);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = c.hairShadow;   // a soft shine
  ctx.beginPath();
  ctx.ellipse(x - 35, y - 95, 40, 12, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function paintKidFace(ctx, x, y) {
  const c = BILLBOARD_COLORS;
  // Eyes with blue middles
  for (const side of [-1, 1]) {
    paintOval(ctx, x + side * 40, y - 10, 24, 28, "#ffffff");
    paintOval(ctx, x + side * 40, y - 5, 12, 14, "#3a7bd5");
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(x + side * 40, y - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(240,120,120,0.45)";   // rosy cheeks
    ctx.beginPath();
    ctx.arc(x + side * 68, y + 35, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  // Freckles
  ctx.fillStyle = "#c98a5a";
  for (const [dx, dy] of [[-58, 22], [-48, 30], [-64, 34], [58, 22], [48, 30], [64, 34]]) {
    ctx.fillRect(x + dx, y + dy, 5, 5);
  }
  // Big open smile
  ctx.fillStyle = "#7a1f1f";
  ctx.beginPath();
  ctx.arc(x, y + 35, 45, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// A corndog on a stick with a mustard squiggle. (x, y) is where the hand holds it.
function paintCorndog(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.fillStyle = "#e8d5a8";             // stick
  ctx.fillRect(-8, 0, 16, 90);
  paintOval(ctx, 0, -80, 38, 95, "#c8782e");   // the corndog
  ctx.strokeStyle = "#ffe14d";           // mustard zigzag
  ctx.lineWidth = 9;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) ctx.lineTo(i % 2 === 0 ? -18 : 18, -150 + i * 24);
  ctx.stroke();
  ctx.restore();
  paintOval(ctx, x - 10, y + 20, 30, 26, BILLBOARD_COLORS.skin);   // hand
}

function paintBillboardWords(ctx, w) {
  const lines = [
    { text: "CRAZY", size: 92, y: 165 },
    { text: "COOPER'S", size: 92, y: 275 },
    { text: "CORNDOGS!", size: 108, y: 400 },
  ];
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  for (const line of lines) {
    // Start big, then shrink until the word fits on the right side of the sign.
    let size = line.size;
    do {
      ctx.font = `900 ${size}px "Arial Black", Impact, system-ui, sans-serif`;
      size -= 4;
    } while (ctx.measureText(line.text).width > w - 580 && size > 30);
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#ffffff";
    ctx.strokeText(line.text, 745, line.y);
    ctx.fillStyle = BILLBOARD_COLORS.stripe;
    ctx.fillText(line.text, 745, line.y);
  }
}
