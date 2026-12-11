# Sky Spy: notes for Claude

- Read `docs/SPEC.md` first. Build one milestone at a time and stop for headset testing.
- Plain HTML and JavaScript with A-Frame 1.8.0 from the CDN. No build step, framework or paid service without asking.
- A beginner reads this code. Keep it simple, keep functions short, and comment in plain language.
- The repository is public. Never add last names, photos, addresses, coordinates or other personal details. The first names on the score board and billboard were approved by the user on 2026-12-10; add no others without asking.
- Every plane comes from a plane source object (`getPlanes()`, optional `markCaught(id)`). Pick the source in `choosePlaneSource()` in `js/game.js`. Do not make game code depend on a specific source.
- Binoculars render a second telephoto camera into a render target each frame while open (`js/binoculars.js`). Keep the lens out of that render, and keep the render target sRGB so photos read back with correct colors.
- Entities with the `scenery` class can block the view of a plane when scoring a photo.
- Real planes sit near the horizon. Keep walls low and keep the city beyond `CONFIG.skyDomeRadius` so scenery does not hide them.
- The player's location lives only in localStorage (`js/location.js`). Never add real coordinates to the code, docs or commits. Use a public airport for tests.
- `worker/plane-proxy.js` is a Cloudflare Worker that the user deploys. Keys go in Worker secrets, never in the repository.
- The local preview server caches files. Reload with fresh fetches (`fetch(url, {cache: 'reload'})`) after editing.
- Target 72 frames per second on the Quest 3. Avoid real-time shadows; use the fake shadow circles in `js/world.js`.
- Local preview: `python3 -m http.server 8000`, then http://localhost:8000.
