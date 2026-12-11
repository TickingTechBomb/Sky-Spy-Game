# Sky Spy: build spec (version 2)

Version 2 keeps the WebXR game and adds binoculars, photo scoring, leveling, real-world sky positions and mixed reality. We build one milestone at a time and test each one on the headset.

## How we build
- Meta Quest 3, Meta Quest Browser, WebXR. A-Frame 1.8.0, plain HTML and JavaScript, no build step.
- Hosted on GitHub Pages: https://tickingtechbomb.github.io/Sky-Spy-Game/
- Every feature also works with a mouse and keyboard in a desktop browser, for quick testing.
- A beginner reads the code: short functions, plain-language comments, settings in `js/config.js`.
- No build step, framework or paid service without asking first.

## Goal
The player looks up from their real location, spots aircraft flying overhead, raises both hands like binoculars to zoom in, snaps photos and builds a collection of leveled aircraft cards.

## Core loop
1. Set your location and point the compass arrow at real north (Milestone 6).
2. Look around the sky and see planes where they really are.
3. Hold both controllers up to your eyes to open the binoculars.
4. Push the right thumbstick to zoom until the plane fills the frame.
5. Pull the trigger when the frame turns green to take a photo.
6. Earn XP and coins, and add the photo to the plane's card.
7. Open the collection with the left menu button to look at your cards.

## Key design rules
- **Plane source:** the game gets planes from one plane source (`getPlanes()`). Simulated, free live and Flightradar24 sources plug in without changes to the game code.
- **Original game:** similar mechanics to other spotting games are fine, but our tier names, numbers and items are our own.
- **Privacy:** location is typed in or picked at run time and stays on the device. It is never stored in the code or repository. Coordinates are rounded before any request.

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

### Milestone 3: XP, coins, levels and saving
- Each photo gives XP to the player and to that model's card. Base XP grows with rarity.
- **Player levels:** level N needs a growing amount of XP. The curve is in `config.js`.
- **Card tiers by model XP (our own names):** Paper, Wood, Copper, Steel, Gold, Jet. The XP limits are in `config.js`.
- **Rarity:** each aircraft type has a rarity score from 0 to 10, grouped into Common, Uncommon, Rare, Epic and Legendary, each with its own color.
- **Saving:** progress goes in localStorage; photos go in IndexedDB, which holds more. The game handles empty or failing storage.
- **Done when:** progress and photos survive closing and reopening the browser.

### Milestone 4: clouds
- Drifting clouds made of simple shapes, light enough for 72 frames per second.
- At capture, measure how much of the plane is behind cloud. Less cloud gives more XP, and a clear shot gives a bonus coin.

### Milestone 5: collection room and menu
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
- No copied airline logos, Flightradar24 photos or other games' art. We draw everything ourselves.
- Keep the frame rate smooth on the headset: 72 frames per second or better.

## Ideas for later
Travel to other airports, trading cards with friends (needs accounts and parent controls, so plan it separately), and higher-detail plane models.
