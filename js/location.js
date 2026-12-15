// ============================================================
// PLAYER LOCATION: where you are spotting from, and which way is north.
// It is saved only on this device (in the browser's storage).
// It is never put in the code or sent anywhere except, rounded to
// about 1 km, to our plane proxy to ask which planes are nearby.
// The proxy keeps no records and asks the feed only about a 28 km tile.
// Saved places (js/place-search.js) stay on this device too.
//
// The passcode for real planes is saved here too. Only people you give
// a passcode to can see real planes.
// ============================================================

const LOCATION_KEY = "skySpy.location";
const PASSCODE_KEY = "skySpy.passcode";
const NORTH_KEY = "skySpy.northTurn";   // north is saved on its own, so it works without a location
const PASSCODE_HEADER = "X-Sky-Spy-Passcode";   // must match the plane proxy
const FIND_ME_TIMEOUT_MS = 15000;   // give up looking after 15 seconds

// A number saved on this device, or null if there is none.
function readNumber(key) {
  try {
    const text = localStorage.getItem(key);
    const value = Number(text);
    return text !== null && Number.isFinite(value) ? value : null;
  } catch (error) {
    console.warn("Could not read " + key + ":", error);
    return null;
  }
}

const PlayerLocation = {
  // Gives back { lat, lon, groundMeters, placeName } or null if not set.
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

  // The saved place we are at, or "" if the numbers were typed or found.
  placeName() {
    const place = this.get();
    return (place && place.placeName) || "";
  },

  // Which way is north, in degrees (the dome's turn). 0 until it is set.
  // Older versions kept it inside the saved location, so we look there too.
  northTurn() {
    const saved = readNumber(NORTH_KEY);
    if (saved !== null) return saved;
    const place = this.get();
    return (place && place.northTurn) || 0;
  },

  // True once north has been set on this device.
  hasNorth() {
    const place = this.get();
    return readNumber(NORTH_KEY) !== null || Boolean(place && Number.isFinite(place.northTurn));
  },

  saveNorthTurn(degrees) {
    try {
      localStorage.setItem(NORTH_KEY, String(degrees));
    } catch (error) {
      console.warn("Could not save the north setting:", error);
    }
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
    document.querySelector("#airport-input").addEventListener("input", (event) => this.showAirports(event.target.value));
    document.querySelector("#use-place").addEventListener("click", () => this.usePlace());
    document.querySelector("#delete-place").addEventListener("click", () => this.deletePlace());
    this.fillPlaces();
    const place = PlayerLocation.get();
    if (place) this.fillIn(place);
    // Older versions saved north inside the location. Move it to its own spot once.
    if (place && Number.isFinite(place.northTurn) && readNumber(NORTH_KEY) === null) {
      PlayerLocation.saveNorthTurn(place.northTurn);
    }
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
    document.querySelector("#place-name").value = place.placeName || "";
  },

  // ---------- Airport search ----------

  showAirports(text) {
    const list = document.querySelector("#airport-results");
    list.replaceChildren();
    for (const airport of searchAirports(text)) {
      const button = document.createElement("button");
      button.textContent = airportLabel(airport);
      button.addEventListener("click", () => this.pickAirport(airport));
      list.appendChild(button);
    }
  },

  pickAirport(airport) {
    this.fillIn({ lat: airport.lat, lon: airport.lon, groundMeters: airport.groundMeters, placeName: "" });
    document.querySelector("#airport-results").replaceChildren();
    document.querySelector("#airport-input").value = airport.code;
    this.status.textContent = `Using ${airport.code} ${airport.name}. This is approximate: ` +
      "planes may sit a little off if you are more than a few miles away. Press Save.";
  },

  // ---------- Saved places ----------

  fillPlaces() {
    const select = document.querySelector("#place-select");
    const places = SavedPlaces.list();
    select.replaceChildren(new Option(places.length ? "Choose a place" : "No saved places yet", ""));
    for (const place of places) select.appendChild(new Option(place.name, place.name));
    select.value = PlayerLocation.placeName();
  },

  // Use a saved place, with its own north setting, and start again.
  usePlace() {
    const place = SavedPlaces.find(document.querySelector("#place-select").value);
    if (!place) {
      this.status.textContent = "Choose a saved place first.";
      return;
    }
    const passcode = document.querySelector("#passcode-input").value.trim();
    const { lat, lon, groundMeters } = place;
    if (!PlayerLocation.save({ lat, lon, groundMeters, placeName: place.name }) || !Passcode.save(passcode)) {
      this.status.textContent = "This browser would not save it.";
      return;
    }
    if (Number.isFinite(place.northTurn)) PlayerLocation.saveNorthTurn(place.northTurn);
    window.location.reload();
  },

  deletePlace() {
    const name = document.querySelector("#place-select").value;
    if (!name) return;
    SavedPlaces.remove(name);
    this.fillPlaces();
    this.status.textContent = `Deleted "${name}" from this device.`;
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

  // If a name was typed, keep these numbers as a saved place, with the current north.
  // Gives back the name, or "" if none.
  saveNamedPlace(lat, lon, groundMeters) {
    const name = document.querySelector("#place-name").value.trim();
    if (!name) return "";
    const northTurn = PlayerLocation.hasNorth() ? PlayerLocation.northTurn() : null;
    SavedPlaces.save({ name, lat, lon, groundMeters, northTurn });
    return name;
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
    const passcode = document.querySelector("#passcode-input").value.trim();
    const placeName = this.saveNamedPlace(lat, lon, groundMeters);
    const saved = PlayerLocation.save({ lat, lon, groundMeters, placeName }) && Passcode.save(passcode);
    if (!saved) {
      this.status.textContent = "This browser would not save it, so real planes cannot start.";
      return;
    }
    window.location.reload();   // start again with real planes
  },
};

document.addEventListener("DOMContentLoaded", () => LocationScreen.init());
