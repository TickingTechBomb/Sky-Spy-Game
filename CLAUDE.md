# Sky Spy: notes for Claude

- Read `docs/SPEC.md` first. Build one milestone at a time and stop for headset testing.
- Plain HTML and JavaScript with A-Frame 1.8.0 from the CDN. No build step, framework or paid service without asking.
- A beginner reads this code. Keep it simple, keep functions short, and comment in plain language.
- The repository is public. Never add last names, photos, addresses, coordinates or other personal details. The first names on the score board and billboard were approved by the user on 2026-12-10; add no others without asking.
- Every plane comes from a plane source object (`getPlanes()`, optional `markCaught(id)`). Pick the source in `choosePlaneSource()` in `js/game.js`. Do not make game code depend on a specific source.
- A-Frame 1.8 raycasters only see meshes owned by the entity that has the `catchable` class, so the class goes on each plane's hit-area child, not on the plane root.
- Target 72 frames per second on the Quest 3. Avoid real-time shadows; use the fake shadow circles in `js/world.js`.
- Local preview: `python3 -m http.server 8000`, then http://localhost:8000.
