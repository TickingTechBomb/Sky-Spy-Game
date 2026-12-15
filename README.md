# Sky Spy

A VR plane spotter for the Meta Quest 3. You stand on an open airfield and see the real planes flying near you, each in its true spot in the sky. Point at a plane to see its airline, make and model, height, speed and route.

It is plain HTML and JavaScript with [A-Frame](https://aframe.io). There is no build step.

## Play it

- **Online:** https://tickingtechbomb.github.io/Sky-Spy-Game/
- **On the Quest 3:** open that link in the Meta Quest Browser and press the VR goggles button.
  - Point either controller at a plane's orange ring. Close to it, the laser snaps on and the ring turns green.
  - Pull the trigger to open the info panel. A line runs from the panel to the plane.
  - Pull the trigger at empty sky, or press A, B, X or Y, to close it.
  - Press Y for the binoculars. Push the right thumbstick to zoom, and pull a trigger to see the plane in the middle.
  - Press down on the left thumbstick to set north.
- **On a computer:** drag with the mouse to look around. The circle in the middle is your pointer.
  - Click to open a plane's info. Press Esc to close it.
  - Right-click (or press B) for the binoculars. Scroll to zoom and click to pick the plane in the middle.
  - Press N to set north.

## Real planes

The game can show real planes flying near you right now.

1. Set up the free plane proxy once. The steps are in `worker/README.md`.
2. Open the game and press **Change location**. Use your location or type it in, and enter your passcode. Both stay on your device.
   Real planes need a passcode from the owner. Without one, no real planes show.
3. In VR, face north and press down on the left thumbstick (or **N** on a keyboard). The yellow arrow on the ground now points north.

Without a location or proxy, the game uses pretend planes. Real plane data comes from [adsb.lol](https://adsb.lol) under the Open Database License. Routes and aircraft details come from [adsbdb.com](https://www.adsbdb.com). Routes are a best guess from the flight number and can be wrong.

## Run it on your computer

Browsers block some features on pages opened straight from a file, so run a small local web server:

```bash
cd "Sky-Spy-Game"
python3 -m http.server 8000
```

Then open http://localhost:8000 in Chrome or Edge.

To try VR without the headset, install Meta's **Immersive Web Emulator** browser extension.

## Test it on the Quest 3

WebXR only works on HTTPS pages or on `localhost`. The easiest way is to publish (below) and open the online link on the headset.

## Publish

1. Commit and push to the `main` branch.
2. The first time only: on GitHub, open **Settings > Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.
3. Wait a minute or two, then reload the online link.

## Change how it works

Open `js/config.js`. It has how close the laser snaps, how far away the info panel floats, binocular zoom, how many real planes show, how big they look, and the pretend plane settings. Save, then reload the page.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The 3D scene: sky, grass, runway, trees, compass and player |
| `js/config.js` | Settings you can change |
| `js/planes-mock.js` | Mock planes for testing (add `?mock` to the address) |
| `js/planes-live.js` | The real plane source, through the plane proxy |
| `js/location.js` | The "Where are you?" screen and the compass |
| `js/place-search.js` | Airport search and saved places (each with its own north) |
| `js/airports-data.js` | Public airports for the search, from OurAirports (public domain) |
| `js/recenter.js` | Notices when the Quest recenters your view, so north can be checked |
| `js/settings-panel.js` | The settings card (left grip or O): paths, nearby distance, labels, units, sky |
| `js/units.js` | Writes heights, speeds and distances in imperial or metric |
| `manifest.webmanifest`, `icons/` | Lets the Quest Browser add Sky Spy to your library, with its icon |
| `docs/BETA.md` | How to invite beta testers, and what to send them |
| `js/sky-math.js` | Turns a real plane's latitude, longitude and height into a spot in our sky |
| `worker/plane-proxy.js` | The small server that fetches real planes (see `worker/README.md`) |
| `js/game.js` | Puts planes in the sky, moves them and gives each one a glyph and label |
| `js/pointer.js` | The controller lasers and the screen pointer: snapping to planes and picking them |
| `js/info-panel.js` | The info panel for the plane you picked |
| `js/plane-drawing.js` | Our own side-view drawing of each plane type, used on the info panel |
| `js/plane-model.js` | Builds each plane out of simple shapes |
| `js/world.js` | Paints the sky, grass and concrete, and builds the trees |
| `js/binoculars.js` | The binoculars: zoomed lens view and picking the plane in the middle |
| `js/effects.js` | Little sounds and controller buzzes |
| `docs/SPEC.md` | The build plan, milestone by milestone |

## Rules we follow

- No accounts, chat, analytics or ads.
- No last names, photos, addresses or other personal details in this repository. First names appear only where the family chose to show them.
- No copied airline logos or photos. We draw every plane ourselves.
- Airlines and tail numbers in the pretend planes are made up.
- Your location stays on your device. It is rounded to about 1 km before the game asks for nearby planes, and it is never put in this repository.
- Real plane data needs a passcode. Passcodes live only in Cloudflare and on each person's device, never in this repository.
