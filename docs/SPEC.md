# Sky Spy: build spec (version 4, Sky Dome prototype)

**Version 4 (December 2026, branch `sky-dome`) follows `docs/SKY-DOME-HANDOFF.md`.** Read it first. The native Unity store app is on hold until this WebXR prototype proves the idea. Version 3 (below) is the starting point.

## How the handoff fits the existing work

We keep the existing stack: A-Frame 1.8.0 (Three.js underneath), plain JavaScript, no build step. It already supports `immersive-ar` passthrough, controllers and HTTPS testing on GitHub Pages, so the handoff's "keep a viable stack" rule applies. The Cloudflare Worker stays as the backend.

| Handoff piece | Existing work | Plan |
|---|---|---|
| ENU conversion, bearing | `js/sky-math.js` | Keep. Add tests for signs and yaw. |
| Calibration yaw | `northTurn` in `js/location.js`, set by facing north | Keep the number and its sign. Replace "face north and press" with the drag dome (Milestone 0). |
| Dead reckoning | `js/planes-live.js` moves planes from speed, track and climb | Keep. Add smooth blending at each refresh (Milestone 2). |
| Backend tile cache | `worker/plane-proxy.js`, 15 s cache on a 1 km grid, passcode | Keep. Move to 30 s, coarser shared tiles, add attribution and timestamps (Milestone 2). |
| Selection and detail panel | `js/pointer.js`, `js/info-panel.js` | Keep. Restyle for glyphs (Milestone 1). |
| Glyphs, labels, blue and grey paths | Low-poly drawn planes | Replace with luminous glyphs (Milestone 1). Plane models stay for the binoculars. |
| Manual location | Latitude and longitude boxes | Keep. Add airport code and city search (Milestone 3). |
| Virtual airfield | `js/world.js` | Hidden in AR. Still shown in desktop and VR preview. |
| Binoculars | `js/binoculars.js` | Not in the handoff. Kept as is. |

Conflicts to settle later:
- Milestone 4 asks for basic analytics; version 3 ruled out analytics. Decide before Milestone 4.
- The handoff makes Flightradar24 a poor primary feed and suggests Radixwave for a paid launch. This replaces the Flightradar24 plan in Milestone 8 below.
- Tests: the handoff wants unit tests. We run them with Node's built-in test runner (`node --test tests/*.test.js`), so there is still no build step.

## Milestone 0: calibration dome (version 4)
- An AR button enters `immersive-ar` with passthrough. The airfield hides; planes and the dome stay.
- A sky dome around the player: bold N-S and E-W arcs overhead, lines every 15 degrees, rings at 15, 30, 45 and 60 degrees up, and N, NE, E, SE, S, SW, W, NW labels.
- **Calibrate:** press the left thumbstick (C on a keyboard). Hold a trigger and sweep sideways to turn the dome (mouse drag on a computer). Flick the left thumbstick sideways for 1 degree, the right one for 5 degrees (arrow keys, Shift for 5). Press A (Enter) for "North is set."
- **Reality to Sky:** push the left thumbstick up or down to fade from passthrough to a night sky. X (keys 1, 2, 3) steps through Passthrough, X-ray and Night. B (P) returns to full passthrough at once.
- A frame-rate readout on the left hand while `CONFIG.showFrameRate` is on.
- The north setting and sky level are saved on this device.
- **Done when:** on Quest 3 indoors, we can enter AR, drag north into place in under 30 seconds, fade the room into the night dome, leave and re-enter AR without broken state, and hold a steady frame rate.
- **Status (2026-12-12):** passed on Quest 3. AR passthrough works after turning on A-Frame's AR button (`XRMode: xr`). North held after a second calibration; one shift is most likely a Quest recenter.

## Milestone 1: mock sky (version 4)
- **Mock planes** (`js/planes-mock.js`): 80 made-up planes (`CONFIG.mockPlaneCount`) with real-looking reports: latitude, longitude, altitude, speed, track and climb. Some climb out of or descend into a pretend airport. Callsigns start with MCK or MOCK so nobody mistakes them for real flights. Used when no location is saved, or with `?mock` in the address. Since Milestone 2, live mode never fills in with mock planes.
- **One pipeline** (`js/sky-traffic.js`): real and mock reports go through the same code into the sky. Up to `CONFIG.maxPlanes` (100) planes, closest first.
- **Glyphs** (`js/sky-glyphs.js`) replace the rings: shapes for wide-body, jet, regional, turboprop, small plane, helicopter and unknown. Color shows altitude (mint low, cyan, blue, lavender high). Green when pointed at, amber once picked. Only the 12 closest planes (`CONFIG.maxModels`) build a drawn model, for the binoculars.
- **Labels:** callsign, type and altitude (FL350 above 18,000 ft, arrows for climbing or descending). At most 10, 15 or 20 by density, closest first, skipping labels within 7 degrees of another. The picked plane always has one.
- **Paths** (`js/sky-paths.js`): blue for the past, grey dashes for a straight-line guess of the future. Short paths show 1 minute each way. The picked plane shows 3 minutes back, 5 minutes ahead and marks at +1, +2 and +5 minutes. History lasts 3 minutes in memory only, never saved.
- **Controls:** right thumbstick press (M) cycles paths Off, Selected, Nearby, All. Right grip (L) cycles labels Minimal, Normal, Detailed. Nearby means within `CONFIG.nearbyMiles` (15).
- **Not yet:** hand pinch selection (controllers only for now), destination arcs, and smooth blending at each refresh (Milestone 2).
- **Done when:** with 50 to 100 mock planes on Quest 3, the sky is readable, paths do not turn into spaghetti, picking is obvious, and the frame rate holds near 72.
- **Status (2026-12-14):** passed on Quest 3: 80 mock planes, not crowded, about 90 fps. After testing, paths became wider face-on strips (the picked plane's twice as wide), and glyphs became flat cards that keep their noses along their paths when you tilt your head.

## Milestone 2: live aircraft (version 4)
- **Shared tiles** (`worker/plane-proxy.js`): the Worker snaps each location to a tile a quarter degree across (about 28 km) and asks adsb.lol about everything within 36 nautical miles of the tile's middle. Everyone in a tile shares one answer for 30 seconds. adsb.lol sees only the tile's middle.
- **Every answer** carries `center`, `radiusNm`, `generatedAt`, `provider`, `attribution`, `stale` and `aircraft`.
- **Feed trouble:** if adsb.lol fails, the Worker sends its last good answer for up to 5 minutes, marked `stale`. With none saved, it passes on 429 (with `Retry-After`) or sends 502.
- **The game asks every 30 seconds** (`CONFIG.livePollSeconds`). A plane's age counts from when the feed heard it, not from when we asked, so cached answers do not make planes jump.
- **Smooth correction:** when new data arrives, a plane glides from where it was shown to its corrected spot over about 2 seconds (`CONFIG.blendSeconds`). A miss bigger than 10 degrees (`CONFIG.jumpDegrees`) jumps instead.
- **Old planes:** a plane missing from an answer stays, fades after 45 seconds (`CONFIG.stalePlaneSeconds`), and goes after 90 (`CONFIG.oldestPlaneSeconds`). Its info panel says "last heard N s ago".
- **Honest states** on the hand display: looking, real planes, no planes above your horizon, feed busy (waits as long as asked, at least 60 s), feed not answering (waits twice as long each time, up to 2 minutes), and feed slow (stale data). Live mode no longer fills in with mock planes.
- **Data line** on the hand display: data age and "Plane data: adsb.lol (ODbL 1.0)".
- **The Worker must be redeployed** (see `worker/README.md`). Until then, the game still works with the older Worker.
- **Done when:** real planes around a mid-size airport appear in about the right part of the dome and move smoothly, without jumping at each refresh.
- **Status (2026-12-14):** passed on Quest 3 with the new Worker deployed: planes glide smoothly at each refresh.
- **Settled (2026-12-15):** the Worker cache does work on our `workers.dev` address. The hand display showed "Shared cache: on", so players in the same tile share one answer every 30 seconds.

## Milestone 3: location and recalibration (version 4)
Changed from the handoff on 2026-12-14: **no phone pairing or phone compass relay.** The location stays only on the device, so nothing about where you are passes through the Worker beyond the rounded ask for planes.
- **Airport search** (`js/place-search.js`, `js/airports-data.js`): type an airport code (ORD or KORD) or a city and pick from the list. It fills latitude, longitude and ground height, and says the spot is approximate. The list holds 4,576 public airports from OurAirports (public domain): every large airport and every medium airport with a passenger code. Searching never leaves the device.
- **Saved places:** name a spot when saving it. Each saved place keeps its own north; setting north updates the place you are at. Choose or delete places on the setup screen. Saved only on this device.
- **Recenter watch** (`js/recenter.js`): when the Quest recenters the view, the hand display says so for 20 seconds. If the Quest says how far it turned, north is turned back to match and you are asked to check it; otherwise you are asked to set north again.
- **First run:** entering AR with no north set opens north setup (built in Milestone 0).
- **Done when:** a first-time user can go from opening the address to calibrated live traffic by typing only an airport code or using "Use my location", and a recenter during use is noticed.
- **Status (2026-12-15):** passed on Quest 3.

## Milestone 4: prototype hardening (version 4)
Changed from the handoff on 2026-12-15: **no analytics.** The version 3 rule stands; nothing about use is counted or sent.
- **Settings panel** (`js/settings-panel.js`): the left grip (O on a keyboard) opens a card in front of you. Point and pull the trigger: Paths, Nearby distance (5, 10, 15 or 25 miles), Labels, Units (imperial or metric) and Sky (Passthrough, X-ray, Night). The trigger away from the card closes it. Choices are saved on the device.
- **Units** (`js/units.js`): feet, mph and miles, or meters, km/h and kilometers, on labels, the info panel and the hand display. High planes stay flight levels (FL350).
- **Performance:** already met. Glyphs are cheap flat cards (instancing not needed at 90 fps with 80 planes), paths share two meshes, labels are capped at 20, and fixed foveation is on (`foveationLevel: 1`).
- **Recovery:** leaving AR cancels unsaved north setup and puts the binoculars and settings away; recenter watch reattaches on re-entry. With no internet, the hand display says so and the game asks again the moment the connection or the page comes back (unless the feed asked us to wait).
- **Web app:** `manifest.webmanifest` and icons in `icons/` (our own drawing), so the Quest Browser can add Sky Spy to the library. No service worker, so updates always load fresh.
- **Safety notice:** "For fun and learning only. Not for navigation or safety decisions." on the setup screen and the settings card.
- **Private beta:** GitHub Pages (HTTPS) plus one passcode per tester. `docs/BETA.md` has the invite steps and the message to send.
- **Shared cache check:** the Worker's `/health` (passcode required) saves and reads back a made-up value. The hand display shows "Shared cache: on" or "OFF". This settles the open question from Milestone 2.
- **Done when:** a few Quest owners can open the address, set north and see live traffic without help.
- **Status (2026-12-15):** passed on Quest 3: settings panel, units, sky mode and Wi-Fi recovery work, and the shared cache is on. Next: invite a few testers (`docs/BETA.md`).

---

# Version 3 (kept for reference)

Version 3 turns Sky Spy into a live plane viewer (see below). We build one milestone at a time and test each one on the headset.

## How we build
- Meta Quest 3, Meta Quest Browser, WebXR. A-Frame 1.8.0, plain HTML and JavaScript, no build step.
- Hosted on GitHub Pages: https://tickingtechbomb.github.io/Sky-Spy-Game/
- Every feature also works with a mouse and keyboard in a desktop browser, for quick testing.
- A beginner reads the code: short functions, plain-language comments, settings in `js/config.js`.
- No build step, framework or paid service without asking first.

## Direction change (version 3, December 2026)
Sky Spy is now a live plane viewer, not a game. The scoring, cards, photo capture, buildings, walls and signs are gone. Milestones 3, 4 and 5 below are dropped.

- **Planes:** real planes near the player's location, each in its true direction in the sky, with an orange ring.
- **Pointing:** point either controller near a ring. The laser snaps to the plane and the ring turns green.
- **Info panel:** the trigger opens a panel that follows the plane, with a line from the panel to the plane. It shows the airline, flight number, make and model, height, speed and route (a best guess from adsbdb.com). The trigger at empty sky, or A, B, X or Y, closes it.
- **Picture:** our own drawing of the plane type. Real photos are not possible: Planespotters' terms forbid relaying images, and its images cannot be used as VR textures.
- **Binoculars:** the Y button brings them up for zoom. The trigger picks the plane in the middle.
- **Compass:** press down on the left thumbstick while facing north.

## Milestones

### Milestone 1: first playable (done)
Airfield, simulated planes, laser catching, cards and score.

### Milestone 2: binoculars and photo capture (done)
- **Open the binoculars:** both controllers within about 25 cm of the head and pointing forward. Lowering either hand closes them. On a desktop, hold the right mouse button.
- **Lens view:** a second "telephoto" camera renders into the lenses. The rest of the world stays normal, which avoids motion sickness.
- **Zoom:** the right thumbstick sets 1x to 40x zoom; the mouse wheel does the same on a desktop. At higher zoom, smoothing reduces jitter.
- **Framing box:** the box turns green when at least 70% of the plane is inside it.
- **Capture:** the trigger takes a photo from the telephoto camera and scores the framing. Below 70% the photo fails; 70 to 99% gives partial XP; 100% gives full XP and a coin.
- The laser catch from Milestone 1 is removed.
- **Done when:** on the headset, we can zoom in on a plane, take a green-frame photo and see the photo on the new card.

### Milestone 3: XP, coins, levels and saving (dropped)
- Each photo gives XP to the player and to that model's card. Base XP grows with rarity.
- **Player levels:** level N needs a growing amount of XP. The curve is in `config.js`.
- **Card tiers by model XP (our own names):** Paper, Wood, Copper, Steel, Gold, Jet. The XP limits are in `config.js`.
- **Rarity:** each aircraft type has a rarity score from 0 to 10, grouped into Common, Uncommon, Rare, Epic and Legendary, each with its own color.
- **Saving:** progress goes in localStorage; photos go in IndexedDB, which holds more. The game handles empty or failing storage.
- **Done when:** progress and photos survive closing and reopening the browser.

### Milestone 4: clouds (dropped)
- Drifting clouds made of simple shapes, light enough for 72 frames per second.
- At capture, measure how much of the plane is behind cloud. Less cloud gives more XP, and a clear shot gives a bonus coin.

### Milestone 5: collection room and menu (dropped)
- The left menu button opens a floating menu with the card gallery, sorted by rarity, tier or newest.
- Point at a card to enlarge it, then flip it to see the back: registrations, airlines and routes seen.
- Spend coins on upgrades such as a stabilizer (less jitter at high zoom) and radar range.

### Milestone 6: real location, compass and live planes (built early, December 2026)
- **Location:** a setup screen to type your location or use the browser's location. Ground elevation is typed in or defaults to 0.
- **Compass:** the Quest has no compass, so the player turns a virtual arrow until it points at real north.
- **Sky projection:** convert each plane's latitude, longitude and altitude to East-North-Up meters around the player (WGS84 to ENU).
- **Visual scaling:** keep each plane's true direction in the sky, place it at a comfortable sky-dome distance, and scale the model by its true distance so it looks right.
- **Smooth movement:** between updates, move planes using their ground speed, track and climb rate, and turn them to match their heading.
- **Live data:** adsb.lol (ODbL 1.0). It blocks browser requests (CORS), and airplanes.live now needs a key, so a free Cloudflare Worker (`worker/`) fetches it and returns only the needed fields. The game polls every 15 seconds, only while the page is showing.
- **Visibility:** show only the 12 closest planes above the horizon, each with a yellow ring. Walls are low, and the city stands past the sky dome so it never hides a plane.
- If the source fails, fall back to simulated planes.
- **Still to do:** a small waist-high radar table that shows blips around you.

### Milestone 7: mixed reality mode
- A toggle switches between the virtual airfield and passthrough (WebXR immersive-ar), so planes appear over the real sky.
- In passthrough mode, the airfield, ground and sky are hidden, but planes, clouds and the interface stay.

### Milestone 8: Flightradar24 (optional)
- **Before building:** confirm plan price, credits per call, storage and display terms, and whether the terms allow this kind of game.
- Use only the official API (https://fr24api.flightradar24.com/api), starting with the sandbox. No scraping.
- The API token lives only in a small server-side proxy, never in the page or repository. The proxy returns only the fields we need.
- Cache results, poll no faster than every 30 seconds, and set a hard monthly call limit.
- Delete raw flight data older than 30 days. Keep only game progress and photos.

## Rules for all milestones
- No accounts, chat, friend sharing, analytics or ads.
- The repository is public. No last names, photos of people or personal details. First names only where the family approves them.
- No copied airline logos, Flightradar24 photos or other games' art. We draw every plane ourselves.
- Keep the frame rate smooth on the headset: 72 frames per second or better.

## Ideas for later
Travel to other airports, trading cards with friends (needs accounts and parent controls, so plan it separately), and higher-detail plane models.
