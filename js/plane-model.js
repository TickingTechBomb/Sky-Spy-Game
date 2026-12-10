// ============================================================
// PLANE MODELS: builds each plane out of simple shapes.
// The nose points forward (toward +Z). The "shape" settings in
// config.js decide the wings, engines, tail and extras.
// ============================================================

const WING_COLOR = "#d4dade";   // light gray, used for the wings and back wings

// Builds the whole plane inside planeEl.
function buildPlaneModel(planeEl, plane) {
  const shape = plane.picture.shape;
  const length = shape.length * CONFIG.planeSize;
  // "p" holds everything the builder steps need.
  const p = {
    el: planeEl,
    shape: shape,
    length: length,
    radius: length * 0.055,                     // how thick the body is
    wingHeight: shape.wing === "high" ? length * 0.045 : -length * 0.03,
    bodyColor: plane.picture.bodyColor,
    trimColor: plane.picture.color,
  };
  addBody(p);
  addWings(p);
  addTail(p);
  addEngines(p);
  addExtras(p);
  addHitArea(p);
}

// One part of the plane. Low-poly shapes with flat shading look clean and run fast.
function addPart(p, geometry, color, position, rotation, scale) {
  return addShape(p.el, {
    geometry: geometry,
    material: `color: ${color}; roughness: 0.6; metalness: 0.1; flatShading: true`,
    position: position,
    rotation: rotation || "0 0 0",
    scale: scale || "1 1 1",
  });
}

function addBody(p) {
  const L = p.length, r = p.radius;
  const noseStretch = p.shape.extra === "pointy" ? 4 : 1.8;
  // Main body: a long tube lying on its side.
  addPart(p, `primitive: cylinder; radius: ${r}; height: ${L * 0.72}; segmentsRadial: 12`, p.bodyColor, "0 0 0", "90 0 0");
  // Nose: a stretched ball at the front.
  addPart(p, `primitive: sphere; radius: ${r}; segmentsWidth: 12; segmentsHeight: 8`, p.bodyColor, `0 0 ${L * 0.36}`, "0 0 0", `1 1 ${noseStretch}`);
  // Cockpit window: a dark strip near the nose.
  addPart(p, `primitive: box; width: ${r * 1.3}; height: ${r * 0.35}; depth: ${r * 0.6}`, "#1d2a36", `0 ${r * 0.55} ${L * 0.36 + r * 0.7}`, "-20 0 0");
  // Tail cone: narrows toward the back.
  addPart(p, `primitive: cone; radiusBottom: ${r}; radiusTop: ${r * 0.25}; height: ${L * 0.22}; segmentsRadial: 12`, p.bodyColor, `0 ${r * 0.2} ${-L * 0.47}`, "-90 0 0");
  // A colored stripe along the side, in the airline color.
  addPart(p, `primitive: box; width: ${r * 2.05}; height: ${r * 0.18}; depth: ${L * 0.7}`, p.trimColor, `0 ${-r * 0.25} 0`);
}

function addWings(p) {
  const L = p.length, r = p.radius;
  if (p.shape.wing === "delta") {
    addPart(p, `primitive: triangle; vertexA: 0 0 ${L * 0.15}; vertexB: ${-L * 0.3} 0 ${-L * 0.36}; vertexC: ${L * 0.3} 0 ${-L * 0.36}`,
      WING_COLOR, `0 ${-r * 0.5} 0`).setAttribute("material", "side", "double");
    return;
  }
  const halfSpan = L * 0.5;
  const sweep = p.shape.sweep;
  const sweepRadians = sweep * Math.PI / 180;
  for (const side of [1, -1]) {
    const x = side * (halfSpan / 2) * Math.cos(sweepRadians);
    const z = L * 0.03 - (halfSpan / 2) * Math.sin(sweepRadians);
    addPart(p, `primitive: box; width: ${halfSpan}; height: ${r * 0.18}; depth: ${L * 0.12}`,
      WING_COLOR, `${x} ${p.wingHeight} ${z}`, `0 ${side * sweep} 0`);
  }
}

function addTail(p) {
  const L = p.length, r = p.radius;
  const finHeight = L * 0.17;
  // Tall fin on top, in the airline color.
  addPart(p, `primitive: box; width: ${r * 0.18}; height: ${finHeight}; depth: ${L * 0.13}`,
    p.trimColor, `0 ${r * 0.6 + finHeight / 2} ${-L * 0.47}`, "-25 0 0");
  if (p.shape.tail === "none") return;
  // Small back wings. A "T" tail sits on top of the fin.
  const y = p.shape.tail === "T" ? r * 0.6 + finHeight : r * 0.3;
  const z = p.shape.tail === "T" ? -L * 0.53 : -L * 0.48;
  addPart(p, `primitive: box; width: ${L * 0.36}; height: ${r * 0.14}; depth: ${L * 0.08}`, WING_COLOR, `0 ${y} ${z}`);
}

function addEngines(p) {
  const L = p.length, r = p.radius;
  const engineShape = `primitive: cylinder; radius: ${r * 0.42}; height: ${L * 0.13}; segmentsRadial: 10`;
  if (p.shape.engines === 0) return;
  if (p.shape.engineSpot === "rear") {
    for (const side of [1, -1]) {
      addPart(p, engineShape, p.trimColor, `${side * r * 1.5} ${r * 0.4} ${-L * 0.33}`, "90 0 0");
    }
    return;
  }
  const spots = p.shape.engines === 4 ? [0.15, 0.3] : [0.18];
  const sweepSlope = Math.tan(p.shape.sweep * Math.PI / 180);
  const y = p.wingHeight - r * 0.55;
  for (const spot of spots) {
    for (const side of [1, -1]) {
      const x = side * spot * L;
      const z = p.shape.wing === "delta" ? -L * 0.25 : L * 0.08 - Math.abs(x) * sweepSlope;
      addPart(p, engineShape, p.trimColor, `${x} ${y} ${z}`, "90 0 0");
    }
  }
}

function addExtras(p) {
  const L = p.length, r = p.radius;
  const extra = p.shape.extra;
  if (extra === "hump") {      // 747: upper deck at the front
    addPart(p, `primitive: sphere; radius: ${r * 0.8}; segmentsWidth: 12; segmentsHeight: 8`, p.bodyColor, `0 ${r * 0.55} ${L * 0.22}`, "0 0 0", `1 1 ${L * 0.2 / r}`);
  } else if (extra === "tall") { // A380: two decks the whole way
    addPart(p, `primitive: cylinder; radius: ${r * 0.9}; height: ${L * 0.62}; segmentsRadial: 12`, p.bodyColor, `0 ${r * 0.6} ${L * 0.02}`, "90 0 0");
  } else if (extra === "bulge") { // Beluga: giant cargo bubble
    addPart(p, `primitive: sphere; radius: ${r * 1.7}; segmentsWidth: 14; segmentsHeight: 10`, p.bodyColor, `0 ${r * 1.1} ${L * 0.02}`, "0 0 0", `1 1 ${L * 0.24 / r}`);
  } else if (extra === "prop") {  // small plane: spinning propeller
    const propeller = addPart(p, `primitive: box; width: ${r * 3.2}; height: ${r * 0.25}; depth: ${r * 0.1}`, "#2a2a2a", `0 0 ${L * 0.36 + r * 1.85}`);
    propeller.setAttribute("animation", "property: rotation; to: 0 0 360; loop: true; dur: 150; easing: linear");
  }
}

// The invisible "catch bubble". It is bigger than the plane so catching feels fair.
// The "catchable" class tells the lasers and the mouse they can hit it.
function addHitArea(p) {
  addShape(p.el, {
    class: "catchable",
    geometry: `primitive: sphere; radius: ${p.length * CONFIG.hitAreaSize}; segmentsWidth: 8; segmentsHeight: 6`,
    material: "visible: false",
  });
}
