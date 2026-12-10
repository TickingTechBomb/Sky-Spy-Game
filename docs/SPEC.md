Plane Spotter VR: build spec

Instructions for Claude Code
- Read this whole file first. Ask questions if anything is unclear.
- Build one milestone at a time. Stop after each one so we can test it on the headset.
- Do not add a build step, a framework or a paid service without asking.

Goal
The player stands in an airfield, planes fly overhead, and the player points a controller and pulls the trigger to catch them. Each catch earns a collectible card.

Platform
- Meta Quest 3, Meta Quest Browser, WebXR
- A-Frame 1.8.0: https://aframe.io/releases/1.8.0/aframe.min.js
- Plain HTML and JavaScript
- Hosting on GitHub Pages (HTTPS). WebXR needs HTTPS or localhost.
- It must also play with a mouse in a desktop browser, for quick testing.

Files
- index.html: the scene
- js/config.js: settings a young player can change (plane speed, plane count, colors, points, rarity odds)
- js/planes-sim.js: simulated plane source
- js/game.js: spawning, pointing, catching
- js/cards.js: card display, collection, saving
- js/world.js, js/plane-model.js, js/effects.js: scenery, plane shapes, sound and effects (added during Milestone 1)
- README.md: how to run, test and publish

Key design rule
The game gets planes from one "plane source" function that returns a list of plane objects. Milestone 1 uses a simulated source. Later milestones swap in a live source without changing the game code.

Plane and card fields
id, tailNumber, aircraftType, model, airline, picture, stars (1 to 5), points, position, source (sim or live), caughtAt, timesCaught

Milestone 1: first playable (simulated planes)
- Sky, ground, a runway and a control tower made from basic shapes
- The player does not move through the world. This helps avoid motion sickness.
- 3 to 5 planes in the air, crossing at different heights and speeds
- Planes built from basic shapes, large enough to see easily
- A laser pointer on each controller (laser-controls). Trigger catches the plane.
- Hit area bigger than the plane so catching feels fair
- On a catch: sound, controller vibration if supported, and a card in front of the player
- Score display
Done when: we can enter VR on the Quest 3, catch a plane and see its card.

Milestone 2: collection
- Collection wall showing caught cards, sortable by stars and by newest
- Save with localStorage. Handle the case where storage is empty or fails.
- A repeat catch raises timesCaught and gives 5 points
Done when: cards are still there after closing and reopening the browser.

Rarity for new catches
Stars, spawn chance, points
1, 40%, 10
2, 25%, 25
3, 18%, 50
4, 12%, 100
5, 5%, 250

Simulated planes
1 star: Boeing 737-800, Airbus A320, Cessna 172
2 stars: Embraer E175, Bombardier CRJ900, Airbus A321neo
3 stars: Boeing 787, Airbus A350, C-17
4 stars: Boeing 747-8, Airbus A380
5 stars: Airbus Beluga XL, Concorde (retired, so it is a fun legendary)
Use made up airlines (Lake Michigan Air, Blue Sky Cargo, Pine Tree Express) and made up tail numbers (SIM101).

Milestone 3: live planes from a free source
- Candidates: adsb.fi, airplanes.live, adsb.lol, OpenSky. Check the current terms, rate limits and browser (CORS) support before picking one. Personal, non-commercial use only. Add credit and a link where the terms require it.
- Poll no more than once every 10 seconds. Stop polling when the page is hidden.
- Turn each plane's latitude, longitude and altitude into a direction in the sky from the player's location
- Show a type's rarity from a table in config.js. Unknown types get 2 stars.
- If the source fails, fall back to simulated planes
- Ask for the location at run time and keep it on the device. Never put our address or coordinates in the code or repository. Round coordinates before sending them.

Milestone 4: Flightradar24
- Use only the official API: https://fr24api.flightradar24.com
- No scraping the website or app
- Start in the free sandbox
- The API token must never appear in the web page or repository. Use a small server-side function that holds the token and returns only the fields the game needs.
- Before building, confirm plan price, credits per call and the terms on storing and showing data
- Cache results, poll no faster than every 30 seconds, and set a hard monthly limit on calls

Rules for all milestones
- No accounts, chat, friend sharing, analytics or ads
- The repository is public. No last names, photos or personal details. First names only where the family approves them.
- No copied airline logos or Flightradar24 photos. Use our own shapes or drawings.
- Keep the frame rate smooth on the headset (target 72 frames per second or better)

Ideas for later
3D view of each card, airport theme, trading cards with friends (needs accounts and parent controls, so plan it separately)
