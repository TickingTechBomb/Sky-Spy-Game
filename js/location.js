// ============================================================
// PLAYER LOCATION: where you are spotting from, and which way is north.
// It is saved only on this device (in the browser's storage).
// It is never put in the code or sent anywhere except, rounded to
// about 1 km, to our plane proxy to ask which planes are nearby.
//
// The passcode for real planes is saved here too. Only people you give
// a passcode to can see real planes.
// ============================================================

const LOCATION_KEY = "skySpy.location";
const PASSCODE_KEY = "skySpy.passcode";
const PASSCODE_HEADER = "X-Sky-Spy-Passcode";   // must match the plane proxy
const FIND_ME_TIMEOUT_MS = 15000;   // give up looking after 15 seconds

const PlayerLocation = {
  // Gives back { lat, lon, groundMeters, northTurn } or null if not set.
  get() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCATION_KEY));
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) return saved;
    } catch (error) {
      console.warn("Could not read the saved location:", error);
    }
    return null;
  },

  save(place) {
    try {
      localStorage.setItem(LOCATION_KEY, JSON.stringify(place));
      return true;
    } catch (error) {
      console.warn("Could not save the location:", error);
      return false;
    }
  },

  // Which way is north, in degrees. 0 if no location is saved yet.
  northTurn() {
    const place = this.get();
    if (!place) return 0;
    return place.northTurn || 0;
  },

  // Remember which way is north (the way the player was facing).
  saveNorthTurn(degrees) {
    const place = this.get();
    if (!place) return;
    place.northTurn = degrees;
    this.save(place);
  },
};

// The passcode the plane proxy asks for. Empty text if none is saved.
const Passcode = {
  get() {
    try {
      return localStorage.getItem(PASSCODE_KEY) || "";
    } catch (error) {
      console.warn("Could not read the saved passcode:", error);
      return "";
    }
  },

  save(code) {
    try {
      localStorage.setItem(PASSCODE_KEY, code);
      return true;
    } catch (error) {
      console.warn("Could not save the passcode:", error);
      return false;
    }
  },
};

// The passcode travels in a header, not in the web address, so it stays out of web logs.
function passcodeHeaders() {
  return { [PASSCODE_HEADER]: Passcode.get() };
}

// ---------- The setup screen (before you enter VR) ----------

const LocationScreen = {
  init() {
    this.panel = document.querySelector("#location-panel");
    this.status = document.querySelector("#location-status");
    document.querySelector("#use-my-location").addEventListener("click", () => this.askBrowser());
    document.querySelector("#save-location").addEventListener("click", () => this.saveTyped());
    document.querySelector("#pretend-planes").addEventListener("click", () => this.hide());
    document.querySelector("#change-location").addEventListener("click", () => this.show());
    const place = PlayerLocation.get();
    if (place) this.fillIn(place);
    document.querySelector("#passcode-input").value = Passcode.get();
    // First visit: ask where we are and for the passcode.
    if (CONFIG.liveDataUrl && (!place || !Passcode.get())) this.show();
  },

  show() {
    this.panel.hidden = false;
  },

  hide() {
    this.panel.hidden = true;
  },

  fillIn(place) {
    document.querySelector("#lat-input").value = place.lat;
    document.querySelector("#lon-input").value = place.lon;
    document.querySelector("#ground-input").value = place.groundMeters || 0;
  },

  // The browser asks you first. On a headset, the location comes from Wi-Fi, so it may be rough.
  askBrowser() {
    if (!navigator.geolocation) {
      this.status.textContent = "This browser cannot find your location. Please type it in.";
      return;
    }
    this.status.textContent = "Finding you...";
    navigator.geolocation.getCurrentPosition(
      (found) => this.showFound(found.coords),
      (error) => {
        this.status.textContent = "Could not find you (" + error.message + "). Please type it in.";
      },
      { enableHighAccuracy: false, timeout: FIND_ME_TIMEOUT_MS });
  },

  // Put the found spot in the boxes, rounded to 4 decimals (about 10 meters).
  showFound(coords) {
    this.fillIn({
      lat: +coords.latitude.toFixed(4),
      lon: +coords.longitude.toFixed(4),
      groundMeters: Math.round(coords.altitude || 0),
    });
    this.status.textContent = "Found you! Check the numbers, then press Save.";
  },

  saveTyped() {
    const latText = document.querySelector("#lat-input").value.trim();
    const lonText = document.querySelector("#lon-input").value.trim();
    const lat = Number(latText);
    const lon = Number(lonText);
    const groundMeters = Number(document.querySelector("#ground-input").value) || 0;
    const missing = latText === "" || lonText === "";   // an empty box would count as 0
    if (missing || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      this.status.textContent = "Latitude goes from -90 to 90, and longitude from -180 to 180.";
      return;
    }
    const northTurn = PlayerLocation.northTurn();   // keep the old north setting
    const passcode = document.querySelector("#passcode-input").value.trim();
    const saved = PlayerLocation.save({ lat, lon, groundMeters, northTurn }) && Passcode.save(passcode);
    if (!saved) {
      this.status.textContent = "This browser would not save it, so real planes cannot start.";
      return;
    }
    window.location.reload();   // start again with real planes
  },
};

document.addEventListener("DOMContentLoaded", () => LocationScreen.init());

// ---------- compass: set which way is north ----------
// Face real north (a phone compass helps), then press down on the left
// thumbstick. On a computer, press N.
AFRAME.registerComponent("compass", {
  init() {
    document.querySelector("#left-hand").addEventListener("thumbstickdown", () => this.setNorth());
    window.addEventListener("keydown", (event) => {
      if (event.key === "n" || event.key === "N") this.setNorth();
    });
    this.showNorth();
  },

  setNorth() {
    if (!PlayerLocation.get()) return;   // no real location, so north does not matter
    const camera = this.el.sceneEl.camera;
    const facing = new THREE.Vector3();
    camera.getWorldDirection(facing);
    const degrees = Math.atan2(-facing.x, -facing.z) * 180 / Math.PI;
    PlayerLocation.saveNorthTurn(degrees);
    this.showNorth();
    this.el.sceneEl.emit("north-changed");
  },

  // Turn the "N" arrow on the ground to point north.
  showNorth() {
    const place = PlayerLocation.get();
    this.el.object3D.visible = Boolean(place);
    this.el.object3D.rotation.y = toRadians(PlayerLocation.northTurn());
  },
});
