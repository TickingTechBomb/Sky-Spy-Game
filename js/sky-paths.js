// ============================================================
// SKY PATHS: where planes have been (blue) and where they are
// probably going (grey, dashed). The colors never change.
//
// Short paths: the last minute and the next minute.
// The plane you picked gets the last 3 minutes, the next 5 minutes,
// and small marks at +1, +2 and +5 minutes.
// The grey path is a straight-line guess, not the real route.
//
// All paths share two line objects, redrawn once a second, so 100
// planes with paths still cost only a few draw calls.
// ============================================================

const PAST_COLOR = new THREE.Color("#3fa9ff");     // blue: where it has been
const FUTURE_COLOR = new THREE.Color("#c4ccd4");   // grey: where it is probably going
const PATH_SECONDS = {
  short: { past: 60, future: 60 },
  full: { past: HISTORY_SECONDS, future: FUTURE_SECONDS },
};

AFRAME.registerComponent("sky-paths", {
  init() {
    this.pastLines = this.makeLines(820);
    this.futureLines = this.makeLines(810);
    this.ticks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({
      color: FUTURE_COLOR, size: 7, sizeAttenuation: false, transparent: true, depthTest: false, fog: false,
    }));
    this.prepare(this.ticks, 830);
    this.el.sceneEl.addEventListener("traffic-updated", (event) => this.draw(event.detail.planes));
  },

  makeLines(renderOrder) {
    const material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, fog: false });
    return this.prepare(new THREE.LineSegments(new THREE.BufferGeometry(), material), renderOrder);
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
    for (const object of [this.pastLines, this.futureLines, this.ticks]) {
      object.geometry.dispose();
      object.material.dispose();
      this.el.sceneEl.object3D.remove(object);
    }
  },

  draw(planes) {
    const past = new SegmentList(), future = new SegmentList();
    const ticks = [];
    for (const plane of planes) {
      const kind = SkyView.pathFor(plane);
      if (kind === "none" || !plane.paths) continue;
      addPast(past, plane.paths, PATH_SECONDS[kind].past);
      addFuture(future, plane.paths, PATH_SECONDS[kind].future);
      if (kind === "full") ticks.push(...plane.paths.ticks);
    }
    past.putInto(this.pastLines);
    future.putInto(this.futureLines);
    this.ticks.geometry.dispose();
    this.ticks.geometry = new THREE.BufferGeometry().setFromPoints(ticks.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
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

// Collects line pieces with see-through colors, then hands them to a LineSegments.
class SegmentList {
  constructor() {
    this.positions = [];
    this.colors = [];   // red, green, blue, see-through (4 numbers per point)
  }

  add(from, to, color, alphaFrom, alphaTo) {
    this.positions.push(from.x, from.y, from.z, to.x, to.y, to.z);
    this.colors.push(color.r, color.g, color.b, alphaFrom, color.r, color.g, color.b, alphaTo);
  }

  putInto(lines) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 4));
    lines.geometry.dispose();
    lines.geometry = geometry;
  }
}
