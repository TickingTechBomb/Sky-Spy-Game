// ============================================================
// LIVE PLANE SOURCE: real planes flying near you right now.
// It asks our plane proxy (see worker/) every 30 seconds. Between
// answers, sky-traffic.js moves each plane forward using its speed,
// direction and climb rate ("dead reckoning"), so the planes glide.
//
// It tells the truth about the data:
// - A plane missing from one answer stays for a while, then fades
//   (CONFIG.stalePlaneSeconds) and disappears (CONFIG.oldestPlaneSeconds).
// - If the feed fails or is busy, it keeps the planes it has, says so,
//   and waits longer before asking again.
// - With no internet, it says so and asks again as soon as the
//   connection comes back, or when you come back to the page.
// - If no planes are near you, the sky stays empty. Mock planes only
//   show with ?mock in the address or with no saved location.
//
// Plane data: adsb.lol, Open Database License (ODbL 1.0).
// ============================================================

const LONGEST_WAIT_SECONDS = 120;   // the most we wait between asks after errors
const BUSY_WAIT_SECONDS = 60;       // the least we wait after the feed says "too many asks"
const DEFAULT_ATTRIBUTION = "Plane data: adsb.lol (ODbL 1.0)";

const LivePlaneSource = (function () {
  let reports = {};            // the latest report for each plane, found by hex code
  let nextAskTime = 0;         // when we may ask the proxy again
  let failures = 0;            // errors in a row, to wait longer each time
  let answered = false;        // true once the proxy has answered at least once
  let dataTime = 0;            // when the feed made its latest answer
  let attribution = DEFAULT_ATTRIBUTION;
  let problem = "";            // what is wrong with the feed right now, or ""
  let status = "Looking for real planes...";
  let passcodeRejected = false;  // true after the proxy turns our passcode down
  let busy = false;            // true while the feed has asked us to wait
  let cacheNote = "";          // does the Worker share answers? Asked once (see checkSharedCache)

  // Connection back, or page showing again: ask now instead of waiting.
  function askSoon() {
    if (busy) return;   // the feed asked us to wait; respect that
    nextAskTime = 0;
    failures = 0;
  }
  window.addEventListener("online", askSoon);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) askSoon();
  });

  // Ask the proxy for planes, if it is time.
  async function askProxyIfDue(place, now) {
    if (document.hidden) return;   // page not showing: do not use up the daily limit
    if (navigator.onLine === false) {
      problem = "No internet connection";
      return;
    }
    if (now < nextAskTime) return;
    busy = false;
    nextAskTime = now + CONFIG.livePollSeconds * 1000;
    const url = `${CONFIG.liveDataUrl}?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`;
    const answer = await fetch(url, { headers: passcodeHeaders() });
    if (answer.status === 401) {
      passcodeRejected = true;   // stop asking until a new passcode is saved
      return;
    }
    if (answer.status === 429) return waitBecauseBusy(answer, now);
    if (!answer.ok) throw new Error("The plane proxy said " + answer.status);
    takeAnswer(await answer.json(), now);
    if (!cacheNote) checkSharedCache();
  }

  // Ask the Worker once whether its shared cache works. If not, every ask
  // counts against the feed's daily limit. An older Worker cannot say.
  async function checkSharedCache() {
    cacheNote = "Shared cache: checking";
    try {
      const url = CONFIG.liveDataUrl.replace(/\/planes$/, "/health");
      const answer = await fetch(url, { headers: passcodeHeaders() });
      const data = answer.ok ? await answer.json() : {};
      if (data.cacheWorks === undefined) cacheNote = "Shared cache: unknown (update the Worker)";
      else cacheNote = data.cacheWorks ? "Shared cache: on" : "Shared cache: OFF, each ask counts";
    } catch (error) {
      console.warn("Could not check the shared cache:", error.message);
      cacheNote = "Shared cache: unknown";
    }
  }

  // The feed has had too many asks. Wait as long as it says, and at least a minute.
  function waitBecauseBusy(answer, now) {
    const askedWait = Number(answer.headers.get("Retry-After")) || 0;
    const waitSeconds = Math.max(askedWait, BUSY_WAIT_SECONDS);
    nextAskTime = now + waitSeconds * 1000;
    busy = true;
    problem = `Plane feed is busy. Trying again in ${waitSeconds} s`;
  }

  // Something went wrong. Wait twice as long each time, up to two minutes.
  function waitAfterError(error, now) {
    console.warn("Real planes are not available:", error.message);
    failures += 1;
    const waitSeconds = Math.min(CONFIG.livePollSeconds * 2 ** failures, LONGEST_WAIT_SECONDS);
    nextAskTime = now + waitSeconds * 1000;
    problem = "Plane feed is not answering";
  }

  // Read the proxy's answer. Older Workers send "planes" and "time";
  // newer ones send "aircraft", "generatedAt", "attribution" and "stale".
  function takeAnswer(data, now) {
    const made = Date.parse(data.generatedAt) || data.time || now;
    dataTime = Math.min(made, now);   // a clock a little ahead must not make data from the future
    attribution = data.attribution || DEFAULT_ATTRIBUTION;
    failures = 0;
    answered = true;
    problem = data.stale ? "Plane feed is slow. These planes may be old" : "";
    for (const plane of data.aircraft || data.planes || []) {
      remember({ ...plane, heardAt: dataTime - (plane.seenSecondsAgo || 0) * 1000 });
    }
  }

  // Keep the newest report for each plane, and add it to its blue trail.
  function remember(report) {
    const known = reports[report.hex];
    if (known && known.heardAt >= report.heardAt) return;   // we already have newer news
    reports[report.hex] = report;
    TrackHistory.remember(report);
  }

  function forgetOldPlanes(now) {
    for (const hex of Object.keys(reports)) {
      if (now - reports[hex].heardAt > CONFIG.oldestPlaneSeconds * 1000) delete reports[hex];
    }
  }

  // Text explaining what is wrong with the passcode, or "" if nothing is.
  function passcodeProblem() {
    if (!Passcode.get()) return "Enter your passcode (Change location) to see real planes.";
    if (passcodeRejected) return "Passcode not accepted. Check it under Change location.";
    return "";
  }

  // One honest line about the planes in the sky.
  function describe(count) {
    if (problem && count === 0) return problem + ".";
    if (problem) return `${problem}. ${count} planes shown from older data.`;
    if (!answered) return "Looking for real planes...";
    if (count === 0) return "No real planes above your horizon right now.";
    return `Real planes in your sky: ${count}`;
  }

  return {
    name: "live",

    async getPlanes() {
      const place = PlayerLocation.get();
      if (!place) {
        status = "No location saved. Showing mock planes.";
        return MockPlaneSource.getPlanes();
      }
      status = passcodeProblem();
      if (status) return [];   // no passcode, or a wrong one: no planes at all
      const now = Date.now();
      try {
        await askProxyIfDue(place, now);
      } catch (error) {
        waitAfterError(error, now);
      }
      if (passcodeRejected) {
        status = passcodeProblem();   // the proxy just said no
        return [];
      }
      forgetOldPlanes(now);
      const planes = reportsToGamePlanes(Object.values(reports), place, now, true);
      status = describe(planes.length);
      return planes;
    },

    getStatus() {
      return status;
    },

    // Lines for the hand display: how old the data is, and where it comes from.
    getDataLines() {
      if (!answered) return [attribution];
      const ageSeconds = Math.round((Date.now() - dataTime) / 1000);
      return [`Data age: ${ageSeconds} s   ${cacheNote}`, attribution];
    },
  };
})();
