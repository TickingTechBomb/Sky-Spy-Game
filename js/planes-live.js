// ============================================================
// LIVE PLANE SOURCE: real planes flying near you right now.
// It asks our plane proxy (see worker/) every few seconds. Between
// answers, it moves each plane forward using its speed, direction and
// climb rate ("dead reckoning"), so the planes glide smoothly.
// If the proxy fails or no planes are nearby, it uses mock planes.
// sky-traffic.js turns each report into a plane in our sky.
//
// Plane data: adsb.lol, Open Database License (ODbL 1.0).
// ============================================================

const OLDEST_DATA_SECONDS = 60;  // forget a plane we have not heard about for this long

const LivePlaneSource = (function () {
  let feedPlanes = [];      // the latest real planes from the proxy
  let lastAskTime = 0;
  let status = "Looking for real planes...";
  let passcodeRejected = false;  // true after the proxy turns our passcode down

  // Ask the proxy for planes, but not more often than livePollSeconds.
  async function askProxyIfDue(place) {
    const now = Date.now();
    if (document.hidden) return;   // page not showing: do not use up the daily limit
    if (now - lastAskTime < CONFIG.livePollSeconds * 1000) return;
    lastAskTime = now;
    const url = `${CONFIG.liveDataUrl}?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`;
    const answer = await fetch(url, { headers: passcodeHeaders() });
    if (answer.status === 401) {
      passcodeRejected = true;   // stop asking until a new passcode is saved
      return;
    }
    if (!answer.ok) throw new Error("The plane proxy said " + answer.status);
    const data = await answer.json();
    feedPlanes = (data.planes || []).map((plane) => ({ ...plane, heardAt: now - plane.seenSecondsAgo * 1000 }));
    feedPlanes.forEach((report) => TrackHistory.remember(report));   // for the blue trails
  }

  // Text explaining what is wrong with the passcode, or "" if nothing is.
  function passcodeProblem() {
    if (!Passcode.get()) return "Enter your passcode (Change location) to see real planes.";
    if (passcodeRejected) return "Passcode not accepted. Check it under Change location.";
    return "";
  }

  function freshPlanes(now) {
    return feedPlanes.filter((plane) => (now - plane.heardAt) / 1000 < OLDEST_DATA_SECONDS);
  }

  return {
    name: "live",

    async getPlanes() {
      const place = PlayerLocation.get();
      if (!place) {
        status = "No location saved. Showing mock planes.";
        return MockPlaneSource.getPlanes();
      }
      const problem = passcodeProblem();
      if (problem) {
        status = problem;   // no passcode, or a wrong one: no planes at all
        return [];
      }
      try {
        await askProxyIfDue(place);
      } catch (error) {
        console.warn("Real planes are not available:", error.message);
        feedPlanes = [];
      }
      if (passcodeRejected) return [];   // the proxy just said no
      const now = Date.now();
      const planes = reportsToGamePlanes(freshPlanes(now), place, now, true);
      if (planes.length === 0) {
        status = "No real planes right now. Showing mock planes.";
        return MockPlaneSource.getPlanes();
      }
      status = `Real planes in your sky: ${planes.length}`;
      return planes;
    },

    getStatus() {
      return status;
    },
  };
})();
