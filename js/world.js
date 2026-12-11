// ============================================================
// THE WORLD: sky, grass, concrete, runway, trees and the city.
// We draw every texture with code on a hidden canvas, so there are
// no image files to download and nothing copied from other games.
// ============================================================

// A random number maker that gives the same numbers every time
// for the same "seed". This keeps the city and clouds the same on every visit.
function makeSeededRandom(seed) {
  let state = seed;
  return function () {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Sprinkle tiny light and dark dots so flat colors look like real material.
function addSpeckles(ctx, width, height, count, strength) {
  const random = makeSeededRandom(count);
  for (let i = 0; i < count; i++) {
    const shade = random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${random() * strength})`;
    ctx.fillRect(random() * width, random() * height, 2, 2);
  }
}

// ---------- Texture recipes ----------
// Each recipe says how big the canvas is and how to paint it.
const PATTERNS = {
  grass: { width: 128, height: 128, draw(ctx, w, h) {
    paintSpeckledColor(ctx, w, h, "#62b22f", 900, 0.12);
    paintGridLines(ctx, w, h, "rgba(255,255,255,0.75)", 2);
  } },

  tiles: { width: 128, height: 128, draw(ctx, w, h) {
    paintSpeckledColor(ctx, w, h, "#6b7177", 700, 0.15);
    paintGridLines(ctx, w, h, "rgba(255,255,255,0.85)", 3);
  } },

  concrete: { width: 256, height: 256, draw(ctx, w, h) { paintConcrete(ctx, w, h, "#9aa0a4"); } },
  darkConcrete: { width: 256, height: 256, draw(ctx, w, h) { paintConcrete(ctx, w, h, "#4c5358"); } },

  runway: { width: 256, height: 256, draw(ctx, w, h) {
    paintSpeckledColor(ctx, w, h, "#3a3e43", 1500, 0.15);
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(0, 10, w, 8);          // side lines
    ctx.fillRect(0, h - 18, w, 8);
    ctx.fillRect(20, h / 2 - 4, 110, 8); // center dash
  } },

  windows: { width: 128, height: 128, draw(ctx, w, h) {
    paintSpeckledColor(ctx, w, h, "#e9edf0", 300, 0.08);
    ctx.fillStyle = "#3b4651";
    for (const x of [22, 78]) {
      for (const y of [24, 84]) ctx.fillRect(x, y, 28, 22);
    }
  } },

  hazard: { width: 128, height: 32, draw(ctx, w, h) {
    ctx.fillStyle = "#f2c230";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1d1d1d";
    for (let x = -h; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, h); ctx.lineTo(x + 16, h); ctx.lineTo(x + 16 + h, 0); ctx.lineTo(x + h, 0);
      ctx.fill();
    }
  } },

  sky: { width: 1024, height: 512, draw: paintSky },
};

// Fill the whole canvas with one color, then add speckles.
function paintSpeckledColor(ctx, w, h, color, speckleCount, speckleStrength) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  addSpeckles(ctx, w, h, speckleCount, speckleStrength);
}

// A line along the top edge and the left edge. When the pattern repeats,
// these lines join up into a grid.
function paintGridLines(ctx, w, h, color, thickness) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, thickness);
  ctx.fillRect(0, 0, thickness, h);
}

function paintConcrete(ctx, w, h, color) {
  paintSpeckledColor(ctx, w, h, color, 2500, 0.12);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";  // panel seams
  ctx.lineWidth = 3;
  ctx.strokeRect(1, 1, w - 2, h - 2);
}

// The sky: blue on top, pale near the horizon, with soft clouds.
function paintSky(ctx, w, h) {
  const horizon = h / 2;
  const gradient = ctx.createLinearGradient(0, 0, 0, horizon);
  gradient.addColorStop(0, "#1c64cf");
  gradient.addColorStop(0.55, "#3f9be8");
  gradient.addColorStop(1, "#d3e8f6");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, horizon);
  ctx.fillStyle = "#d3e8f6";
  ctx.fillRect(0, horizon, w, h - horizon);
  paintClouds(ctx, w, horizon);
}

function paintClouds(ctx, w, horizon) {
  const random = makeSeededRandom(42);
  for (let cloud = 0; cloud < 55; cloud++) {
    const x = random() * w;
    const y = horizon * (0.35 + random() * 0.58);   // more clouds near the horizon
    const size = 8 + random() * 22;
    for (let puff = 0; puff < 6; puff++) {
      const px = x + (random() - 0.5) * size * 4;
      const py = y + (random() - 0.5) * size * 0.8;
      paintPuff(ctx, px, py, size * (0.6 + random() * 0.6));
      paintPuff(ctx, px - w, py, size);              // copy across the seam
    }
  }
}

function paintPuff(ctx, x, y, radius) {
  const puff = ctx.createRadialGradient(x, y, 0, x, y, radius);
  puff.addColorStop(0, "rgba(255,255,255,0.85)");
  puff.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = puff;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.8, radius, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Paint each pattern only once, then share it.
const paintedPatterns = {};

function getPatternTexture(patternName, repeat) {
  if (!paintedPatterns[patternName]) {
    const recipe = PATTERNS[patternName];
    const canvas = document.createElement("canvas");
    canvas.width = recipe.width;
    canvas.height = recipe.height;
    recipe.draw(canvas.getContext("2d"), canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;   // keeps grid lines sharp when far away
    paintedPatterns[patternName] = texture;
  }
  const texture = paintedPatterns[patternName].clone();   // clones share the picture
  texture.repeat.set(repeat.x, repeat.y);
  return texture;
}

// ---------- painted: put a pattern on any shape ----------
// Example: <a-box painted="pattern: concrete; repeat: 4 2"></a-box>
AFRAME.registerComponent("painted", {
  schema: {
    pattern: { type: "string" },
    repeat: { type: "vec2", default: { x: 1, y: 1 } },
  },
  init() {
    const paint = () => {
      const mesh = this.el.getObject3D("mesh");
      if (!mesh) return;
      mesh.material.map = getPatternTexture(this.data.pattern, this.data.repeat);
      mesh.material.needsUpdate = true;
    };
    if (this.el.hasLoaded) paint();
    else this.el.addEventListener("loaded", paint);
  },
});

// ---------- Helper to add a child shape ----------
function addShape(parent, attributes) {
  const shape = document.createElement("a-entity");
  for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
  parent.appendChild(shape);
  return shape;
}

// A round, see-through dark spot on the ground that looks like a shadow.
// Real shadows are slow on a headset, so we fake them.
function addFakeShadow(parent, radius) {
  addShape(parent, {
    geometry: `primitive: circle; radius: ${radius}; segments: 20`,
    material: "shader: flat; color: #000; transparent: true; opacity: 0.22; depthWrite: false",
    rotation: "-90 0 0",
    position: "0 0.03 0",
  });
}

// ---------- tree: a pill-shaped tree on a dirt mound ----------
// Example: <a-entity tree="height: 9" position="10 0 -20"></a-entity>
AFRAME.registerComponent("tree", {
  schema: {
    height: { default: 9 },
    color: { default: "#5d8a2a" },
  },
  init() {
    this.el.classList.add("scenery");   // trees can block your view of a plane
    const h = this.data.height;
    addShape(this.el, {
      geometry: `primitive: cylinder; radius: ${h * 0.025}; height: ${h * 0.6}; segmentsRadial: 6`,
      material: "color: #3a3328; roughness: 1",
      position: `0 ${h * 0.3} 0`,
    });
    const crown = addShape(this.el, { position: `0 ${h * 0.72} 0` });
    const crownShape = new THREE.CapsuleGeometry(h * 0.16, h * 0.32, 4, 10);
    const crownMaterial = new THREE.MeshStandardMaterial({ color: this.data.color, roughness: 0.95, flatShading: true });
    crown.setObject3D("mesh", new THREE.Mesh(crownShape, crownMaterial));
    addShape(this.el, {
      geometry: `primitive: sphere; radius: ${h * 0.15}; segmentsWidth: 10; segmentsHeight: 6`,
      material: "color: #4a3a2b; roughness: 1; flatShading: true",
      scale: "1 0.35 1",
    });
    addFakeShadow(this.el, h * 0.3);
  },
});

// ---------- city: white towers all around, outside the airfield walls ----------
AFRAME.registerComponent("city", {
  schema: {
    count: { default: 34 },
    // Buildings stand farther away than the planes fly (CONFIG.skyDomeRadius),
    // so a plane is always in front of the city, never hidden behind it.
    nearest: { default: 420 },   // closest a building can be
    farthest: { default: 700 },  // farthest a building can be
    wallClearance: { default: 400 },  // no buildings inside this square
  },
  init() {
    this.el.classList.add("scenery");   // buildings can block your view of a plane
    const random = makeSeededRandom(7);
    let built = 0;
    while (built < this.data.count) {
      const angle = random() * Math.PI * 2;
      const distance = this.data.nearest + random() * (this.data.farthest - this.data.nearest);
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      // Skip spots inside the square airfield walls.
      if (Math.max(Math.abs(x), Math.abs(z)) < this.data.wallClearance) continue;
      this.addBuilding(x, z, random);
      built += 1;
    }
  },
  addBuilding(x, z, random) {
    const width = 18 + random() * 22;
    const depth = 18 + random() * 22;
    const height = 15 + random() * 45;   // low, so the sky stays open near the horizon
    const building = addShape(this.el, {
      geometry: `primitive: box; width: ${width}; height: ${height}; depth: ${depth}`,
      material: "roughness: 0.9",
      painted: `pattern: windows; repeat: ${Math.round(width / 6)} ${Math.round(height / 6)}`,
      position: `${x} ${height / 2} ${z}`,
      rotation: `0 ${random() * 90} 0`,
    });
    if (height > 50) {
      addShape(building, {
        geometry: "primitive: cylinder; radius: 0.4; height: 14; segmentsRadial: 5",
        material: "color: #cfd5da",
        position: `0 ${height / 2 + 7} 0`,
      });
    }
  },
});
