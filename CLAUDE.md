# Sky Spy: notes for Claude

- Read `docs/SPEC.md` first. Build one milestone at a time and stop for headset testing.
- Plain HTML and JavaScript with A-Frame 1.8.0 from the CDN. No build step, framework or paid service without asking.
- A beginner reads this code. Keep it simple, keep functions short, and comment in plain language.
- The repository is public. Never add last names, photos, addresses, coordinates or other personal details. The score board and billboard with first names were removed on 2026-12-10; add no names without asking.
- Since 2026-12-10 this is a live plane viewer, not a game: no scoring, cards or photo capture. Point at a plane's ring, pull the trigger, and an info panel shows (`js/pointer.js`, `js/info-panel.js`).
- Every plane comes from a plane source object (`getPlanes()`). Pick the source in `choosePlaneSource()` in `js/game.js`. Live planes add a `live` object (hex, callsign, typeCode, altitudeFt, speedKnots); other code must still work without it.
- Binoculars (Y button) render a second telephoto camera into a render target each frame while open (`js/binoculars.js`). Keep the lens out of that render, and keep rings, lasers and the info panel on `MARKER_LAYER` so the lens does not film them.
- Real planes sit near the horizon. Do not add tall scenery around the player.
- Outside photos: Planespotters and airport-data images send no CORS header, so they cannot be WebGL textures, and Planespotters' terms forbid proxying or re-hosting their images. The panel uses our own drawing.
- The player's location lives only in localStorage (`js/location.js`). Never add real coordinates to the code, docs or commits. Use a public airport for tests.
- `worker/plane-proxy.js` is a Cloudflare Worker that the user deploys. Keys go in Worker secrets, never in the repository.
- The Worker requires a passcode (header `X-Sky-Spy-Passcode`) checked against the `ACCESS_CODES` secret, before any cache lookup or data fetch. With no secret it refuses everyone. Never put real passcodes in the code, docs or commits; test with made-up codes.
- The local preview server caches files. Reload with fresh fetches (`fetch(url, {cache: 'reload'})`) after editing.
- Target 72 frames per second on the Quest 3. Avoid real-time shadows; use the fake shadow circles in `js/world.js`.
- Local preview: `python3 -m http.server 8000`, then http://localhost:8000.
