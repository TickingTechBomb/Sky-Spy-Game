# Sky Spy

A VR plane-spotting game for the Meta Quest 3. You stand on an airfield, planes fly overhead, and you raise your controllers like binoculars to zoom in and photograph them. Each good photo earns points and a collectible card.

It is plain HTML and JavaScript with [A-Frame](https://aframe.io). There is no build step.

## Play it

- **Online:** https://tickingtechbomb.github.io/Sky-Spy-Game/
- **On the Quest 3:** open that link in the Meta Quest Browser and press the VR goggles button.
  - Hold both controllers up to your eyes to open the binoculars.
  - Push the right thumbstick up to zoom in and down to zoom out.
  - Pull a trigger when the framing box turns green to take a photo.
  - Lower your hands to see your new card.
- **On a computer:** drag with the mouse to look around.
  - Right-click (or press B) to open or close the binoculars.
  - Scroll to zoom, drag to aim, and click to take a photo.

## Real planes

The game can show real planes flying near you right now.

1. Set up the free plane proxy once. The steps are in `worker/README.md`.
2. Open the game and press **Change location**. Use your location or type it in. It stays on your device.
3. In VR, face north and press **X** on the left controller (or **N** on a keyboard). The yellow arrow on the ground now points north.

Without a location or proxy, the game uses pretend planes. Real plane data comes from [adsb.lol](https://adsb.lol) under the Open Database License.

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

## Change the game

Open `js/config.js`. It has plane speed, how many planes fly, plane sizes, binocular zoom and steadiness, framing rules, colors, points and rarity odds. Save, then reload the page.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The 3D scene: sky, ground, runway, tower, score board, player |
| `js/config.js` | Settings you can change |
| `js/planes-sim.js` | The pretend plane source |
| `js/planes-live.js` | The real plane source, through the plane proxy |
| `js/location.js` | The "Where are you?" screen and the compass |
| `js/sky-math.js` | Turns a real plane's latitude, longitude and height into a spot in our sky |
| `worker/plane-proxy.js` | The small server that fetches real planes (see `worker/README.md`) |
| `js/game.js` | Puts planes in the sky, moves them and scores photos |
| `js/cards.js` | Makes and draws the collectible cards with your photo |
| `js/plane-model.js` | Builds each plane out of simple shapes |
| `js/world.js` | Paints the sky, grass and concrete, and builds trees and the city |
| `js/binoculars.js` | The binoculars: hand gesture, zoomed lens view, zoom and the framing box |
| `js/framing.js` | How well a plane is framed, blocked views, and turning the lens view into a photo |
| `js/effects.js` | Camera sounds, controller buzz and sparkle |
| `js/billboard.js` | Draws the big corndog billboard on the far wall |
| `docs/SPEC.md` | The build plan, milestone by milestone |

## Rules we follow

- No accounts, chat, analytics or ads.
- No last names, photos, addresses or other personal details in this repository. First names appear only where the family chose to show them.
- No copied airline logos or photos. We draw everything ourselves.
- Airlines and tail numbers in the pretend planes are made up.
- Your location stays on your device. It is rounded to about 1 km before the game asks for nearby planes, and it is never put in this repository.
