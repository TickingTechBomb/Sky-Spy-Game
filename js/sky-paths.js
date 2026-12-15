// ============================================================
// SKY PATHS: where planes have been (blue) and where they are
// probably going (grey, dashed). The colors never change.
//
// Short paths: the last minute and the next minute.
// The plane you picked gets the last 3 minutes, the next 5 minutes,
// and small marks at +1, +2 and +5 minutes.
// The grey path is a straight-line guess, not the real route.
//
// All paths share two ribbon meshes, redrawn once a second, so 100
// planes with paths still cost only a few draw calls.
// Headsets draw plain WebGL lines 1 pixel wide, so each piece of path
// is a thin flat strip turned to face you instead.
// ============================================================

const PAST_COLOR = new THREE.Color("#3fa9ff");     // blue: where it has been
const FUTURE_COLOR = new THREE.Color("#c4ccd4");   // grey: where it is probably going
const PATH_SECONDS = {
  short: { past: 60, future: 60 },
  full: { past: HISTORY_SECONDS, future: FUTURE_SECONDS },
};
// Path width compared to its distance, so it looks the same thickness near or far.
// 0.003 is about 0.17 degrees, roughly 3 to 4 pixels in a Quest 3.
const PATH_WIDTH = { short: 0.003, full: 0.006 };
const TICK_SIZE_PIXELS = 11;

AFRAME.registerComponent("sky-paths", {
  init() {
    this.pastRibbons = this.makeRibbons(820);
    this.futureRibbons = this.makeRibbons(810);
    this.ticks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
      color: FUTURE_COLOR, size: TICK_SIZE_PIXELS, sizeAttenuation: false, transparent: true, depthTest: false, fog: false,
    }));
    this.eye = new THREE.Vector3();
    this.prepare(this.ticks, 830);
    this.el.sceneEl.addEventListener("traffic-updated", (event) => this.draw(event.detail.planes));
  },

  makeRibbons(renderOrder) {
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthTest: false, side: THREE.DoubleSide, fog: false,
    });
    return this.prepare(new THREE.Mesh(new THREE.BufferGeometry(), material), renderOrder);
  },

  // Shared setup: on the marker layer (the binoculars do not film it), drawn after the dome.
  prepare(object, renderOrder) {
    object.renderOrder = renderOrder;
    object.frustumCulled = false;   // paths stretch across the whole sky
    object.layers.set(MARKER_LAYER);
    this.el.sceneEl.object3D.add(object);
    return object;
  },

  remove() {
    for (const object of [this.pastRibbons, this.futureRibbons, this.ticks]) {
      object.geometry.dispose();
      object.material.dispose();
      this.el.sceneEl.object3D.remove(object);
    }
  },

  draw(planes) {
    this.el.sceneEl.camera.getWorldPosition(this.eye);   // strips turn to face this spot
    const past = new RibbonList(this.eye), future = new RibbonList(this.eye);
    const ticks = [];
    for (const plane of planes) {
      const kind = SkyView.pathFor(plane);
      if (kind === "none" || !plane.paths) continue;
      past.width = PATH_WIDTH[kind];
      future.width = PATH_WIDTH[kind];
      addPast(past, plane.paths, PATH_SECONDS[kind].past);
      addFuture(future, plane.paths, PATH_SECONDS[kind].future);
      if (kind === "full") ticks.push(...plane.paths.ticks);
    }
    past.putInto(this.pastRibbons);
    future.putInto(this.futureRibbons);
    this.ticks.geometry.dispose();
    this.ticks.geometry = new THREE.BufferGeometry().setFromPoints(ticks.map(toVector));
  },
});

// Blue trail from the oldest remembered spot to the plane now. Older parts fade out.
function addPast(list, paths, maxSeconds) {
  const now = paths.future[0];
  if (!now) return;
  const points = paths.past.filter((point) => point.ageSeconds <= maxSeconds);
  points.push({ position: now.position, ageSeconds: 0 });
  for (let i = 1; i < points.length; i++) {
    const fadeA = 1 - points[i - 1].ageSeconds / maxSeconds;
    const fadeB = 1 - points[i].ageSeconds / maxSeconds;
    list.add(points[i - 1].position, points[i].position, PAST_COLOR, 0.9 * fadeA, 0.9 * fadeB);
  }
}

// Grey dashes ahead of the plane: draw one step, skip the next.
function addFuture(list, paths, maxSeconds) {
  const points = paths.future.filter((point) => point.aheadSeconds <= maxSeconds);
  for (let i = 1; i < points.length; i += 2) {
    const fade = 0.75 * (1 - points[i].aheadSeconds / (maxSeconds + FUTURE_STEP_SECONDS));
    list.add(points[i - 1].position, points[i].position, FUTURE_COLOR, fade, fade);
  }
}

// Collects path pieces as flat strips with see-through colors, then hands them to a mesh.
// Each piece is 4 corners and 2 triangles. The strip lies across your line of sight,
// so you always see its flat side.
class RibbonList {
  constructor(eye) {
    this.eye = eye;
    this.width = PATH_WIDTH.short;
    this.positions = [];
    this.colors = [];    // red, green, blue, see-through (4 numbers per corner)
    this.corners = [];   // which corners make each triangle
  }

  add(from, to, color, alphaFrom, alphaTo) {
    const a = toVector(from), b = toVector(to);
    const side = this.sideStep(a, b);
    if (!side) return;   // no length, or pointing straight at you: nothing to see
    const first = this.positions.length / 3;
    this.addCorner(a, side, 1, color, alphaFrom);
    this.addCorner(a, side, -1, color, alphaFrom);
    this.addCorner(b, side, 1, color, alphaTo);
    this.addCorner(b, side, -1, color, alphaTo);
    this.corners.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }

  // One corner, half the strip's width to one side of the point (sign 1) or the other (sign -1).
  addCorner(point, side, sign, color, alpha) {
    const halfWidth = sign * this.width * point.distanceTo(this.eye) / 2;
    this.positions.push(point.x + side.x * halfWidth, point.y + side.y * halfWidth, point.z + side.z * halfWidth);
    this.colors.push(color.r, color.g, color.b, alpha);
  }

  // The direction across the strip: at right angles to both the path and your line of sight.
  sideStep(a, b) {
    const along = new THREE.Vector3().subVectors(b, a);
    const toEye = new THREE.Vector3().subVectors(this.eye, a);
    const side = along.cross(toEye);
    return side.lengthSq() > 0 ? side.normalize() : null;
  }

  putInto(mesh) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 4));
    geometry.setIndex(this.corners);
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
}

function toVector(point) {
  return new THREE.Vector3(point.x, point.y, point.z);
}
