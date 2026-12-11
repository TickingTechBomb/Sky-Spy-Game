// ============================================================
// FRAMING AND PHOTOS: how much of a plane is inside the framing
// box, and turning the zoomed lens view into a photo.
// ============================================================

const PHOTO_WIDTH = 512;    // photo size in pixels
const PHOTO_HEIGHT = 320;

// Eight corner points we reuse, so we do not make new ones every frame.
const boxCorners = Array.from({ length: 8 }, () => new THREE.Vector3());

// A box around the plane in the plane's own space, measured once.
function getPlaneLocalBox(planeEl) {
  if (planeEl.localBox) return planeEl.localBox;
  if (!planeEl.hasLoaded) return null;   // its parts are not built yet
  const root = planeEl.object3D;
  root.updateMatrixWorld(true);
  const toPlaneSpace = root.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const partBox = new THREE.Box3();
  root.traverse((part) => {
    if (!part.isMesh) return;
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
    partBox.copy(part.geometry.boundingBox).applyMatrix4(part.matrixWorld).applyMatrix4(toPlaneSpace);
    box.union(partBox);
  });
  if (box.isEmpty()) return null;
  planeEl.localBox = box;
  return box;
}

// How much two ranges overlap, like two rulers laid side by side.
function overlap(low1, high1, low2, high2) {
  return Math.max(0, Math.min(high1, high2) - Math.max(low1, low2));
}

// Where the plane lands in the lens. Screen spots go from -1 to 1 across and up.
// Gives back { planeEl, inside, fill } or null if the plane is not in the box.
//   inside: how much of the plane is inside the framing box (0 to 1)
//   fill:   how much of the box the plane fills (0 to 1)
function measureFraming(planeEl, camera) {
  const box = getPlaneLocalBox(planeEl);
  if (!box) return null;
  const { min, max } = box;
  let i = 0;
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
    boxCorners[i++].set(x, y, z);
  }
  const screen = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  for (const corner of boxCorners) {
    corner.applyMatrix4(planeEl.object3D.matrixWorld).project(camera);
    if (corner.z < -1 || corner.z > 1) return null;   // behind us, or too far away
    screen.left = Math.min(screen.left, corner.x);
    screen.right = Math.max(screen.right, corner.x);
    screen.bottom = Math.min(screen.bottom, corner.y);
    screen.top = Math.max(screen.top, corner.y);
  }
  return scoreScreenBox(planeEl, screen);
}

function scoreScreenBox(planeEl, screen) {
  const half = CONFIG.frameSize;   // the box goes from -half to +half
  const width = screen.right - screen.left;
  const height = screen.top - screen.bottom;
  if (width <= 0 || height <= 0) return null;
  const insideArea = overlap(screen.left, screen.right, -half, half) * overlap(screen.bottom, screen.top, -half, half);
  if (insideArea === 0) return null;
  return {
    planeEl: planeEl,
    inside: insideArea / (width * height),
    fill: Math.max(width, height) / (2 * half),
  };
}

// Check every plane and keep the one that is framed best.
function findBestFraming(planeEls, camera) {
  let best = null;
  for (const planeEl of planeEls) {
    const framing = measureFraming(planeEl, camera);
    if (!framing) continue;
    const isBetter = !best || framing.inside > best.inside ||
      (framing.inside === best.inside && framing.fill > best.fill);
    if (isBetter) best = framing;
  }
  return best;
}

// Is a building, tree or wall between the camera and the middle of the plane?
const viewRay = new THREE.Raycaster();
const planeMiddle = new THREE.Vector3();

function isViewBlocked(planeEl, camera) {
  const blockers = [...document.querySelectorAll(".scenery")].map((el) => el.object3D);
  planeEl.object3D.getWorldPosition(planeMiddle);
  const distance = planeMiddle.distanceTo(camera.position);
  viewRay.set(camera.position, planeMiddle.sub(camera.position).normalize());
  viewRay.far = distance;
  return viewRay.intersectObjects(blockers, true).length > 0;
}

// Is this a good photo? Gives back { ready, text }.
function judgeFraming(framing) {
  if (!framing) return { ready: false, text: "Find a plane" };
  if (framing.blocked) return { ready: false, text: "Something is in the way!" };
  if (framing.fill < CONFIG.minFill) return { ready: false, text: "Zoom in more!" };
  const percent = Math.floor(framing.inside * 100);
  if (framing.inside < CONFIG.goodFraming) {
    return { ready: false, text: `Get it in the box: ${percent}%` };
  }
  return { ready: true, text: `${framing.planeEl.planeData.model}: ${percent}%` };
}

// Copy the zoomed lens picture into a small photo.
function takePhoto(renderer, renderTarget) {
  const { width, height } = renderTarget;
  const pixels = new Uint8Array(width * height * 4);
  renderer.readRenderTargetPixels(renderTarget, 0, 0, width, height, pixels);
  const fullSize = document.createElement("canvas");
  fullSize.width = width;
  fullSize.height = height;
  const ctx = fullSize.getContext("2d");
  const image = ctx.createImageData(width, height);
  const rowLength = width * 4;
  // The graphics card stores rows from the bottom up. Pictures go top down, so flip them.
  for (let row = 0; row < height; row++) {
    image.data.set(pixels.subarray(row * rowLength, (row + 1) * rowLength), (height - 1 - row) * rowLength);
  }
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;   // no see-through spots
  ctx.putImageData(image, 0, 0);
  const photo = document.createElement("canvas");
  photo.width = PHOTO_WIDTH;
  photo.height = PHOTO_HEIGHT;
  photo.getContext("2d").drawImage(fullSize, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);
  return photo;
}
