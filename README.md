# Sky Spy

A VR plane-spotting game for the Meta Quest 3. You stand on an airfield, planes fly overhead, and you point a controller and pull the trigger to catch them. Each catch earns a collectible card.

It is plain HTML and JavaScript with [A-Frame](https://aframe.io). There is no build step.

## Play it

- **Online:** https://tickingtechbomb.github.io/Sky-Spy-Game/
- **On the Quest 3:** open that link in the Meta Quest Browser and press the VR goggles button.
- **On a computer:** drag with the mouse to look around. Click a plane to catch it.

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

Open `js/config.js`. It has plane speed, how many planes fly, plane sizes, colors, points and rarity odds. Save, then reload the page.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The 3D scene: sky, ground, runway, tower, score board, player |
| `js/config.js` | Settings you can change |
| `js/planes-sim.js` | The pretend plane source |
| `js/game.js` | Puts planes in the sky, moves them and catches them |
| `js/cards.js` | Makes and draws the collectible cards |
| `js/plane-model.js` | Builds each plane out of simple shapes |
| `js/world.js` | Paints the sky, grass and concrete, and builds trees and the city |
| `js/effects.js` | Catch sound, controller buzz and sparkle |
| `js/billboard.js` | Draws the big corndog billboard on the far wall |
| `docs/SPEC.md` | The build plan, milestone by milestone |

## Rules we follow

- No accounts, chat, analytics or ads.
- No last names, photos, addresses or other personal details in this repository. First names appear only where the family chose to show them.
- No copied airline logos or photos. We draw everything ourselves.
- Airlines and tail numbers in the pretend planes are made up.
