# Plane proxy setup (Cloudflare Worker)

Web pages are not allowed to read the free plane feed directly. This small
Cloudflare Worker reads it for the game and returns only what the game needs.
The free Cloudflare plan is enough. No card is needed.

## One-time setup

1. Make a free account at https://dash.cloudflare.com/sign-up.
2. In the dashboard, open **Compute**, then **Workers & Pages**. Press
   **Create application**, then **Start with Hello World!**.
3. Name it `sky-spy-planes` and press **Deploy**.
4. Press **Edit code**. Delete everything in the editor, paste in all of
   `worker/plane-proxy.js`, and press **Deploy** again.
5. Copy the Worker's address. It looks like
   `https://sky-spy-planes.YOUR-NAME.workers.dev`.
6. Test it in a browser with a well-known public place, such as a big airport:
   `https://sky-spy-planes.YOUR-NAME.workers.dev/planes?lat=41.98&lon=-87.90`.
   You should see a list of planes.
7. In `js/config.js`, set `liveDataUrl` to that address with `/planes` on the end, and
   `liveInfoUrl` to the same address with `/info` on the end.

Do not test with your home location in the address bar. The game sends it for you, rounded.

## Passcodes: who can see real planes

The game page is public, so the Worker only answers people who have a passcode.
The good passcodes live only in Cloudflare, never in this repository.

1. Make one passcode for each person, such as three or four random words joined
   by dashes (for example `maple-rocket-tuesday-lamp`). Longer is harder to guess.
2. In Cloudflare, open the `sky-spy-planes` Worker, then **Settings**, then
   **Variables and Secrets**. Press **Add**, choose type **Secret**, name it
   `ACCESS_CODES`, and paste the passcodes separated by commas. Press **Deploy**.
3. Give each person their passcode. They type it under **Change location** in the game.
4. To cut someone off, edit `ACCESS_CODES`, remove their passcode, and deploy.

If `ACCESS_CODES` is missing or empty, the Worker turns everyone away.
Testing in a browser address bar now shows "Passcode not accepted", because the
address bar cannot send the passcode.

## Checking the shared cache

Cloudflare's notes disagree on whether the Worker's cache works on a `workers.dev`
address. The game asks the Worker's `/health` once and shows the answer on the
hand display: "Shared cache: on" means nearby players share answers. "OFF" means
every ask counts against the feed's daily limit; a custom domain on the Worker
may fix that. The check stores only a made-up number, never plane data or a location.

## Updating the Worker

When `worker/plane-proxy.js` changes, open the Worker in the Cloudflare dashboard, press
**Edit code**, replace everything with the new file, and press **Deploy**.

## Notes

- The free feed (adsb.lol) allows about 500 requests a day for each server address.
  The Worker groups locations into tiles about 28 km across and shares each tile's
  answer for 30 seconds. The game asks every 30 seconds only while the page is showing.
  That is about four hours of play a day for one tile.
- If adsb.lol fails, the Worker sends the last good answer for up to 5 minutes,
  marked `stale`, so planes do not vanish at once. adsb.lol only ever sees the
  middle of a tile, never the player's spot.
- For more, request a free key at https://www.adsb.lol/mmb. In the Worker's
  **Settings**, then **Variables and Secrets**, add a secret named `ADSB_LOL_KEY`.
  Never put the key in this repository.
- Only the game's own web pages may read the Worker's answers (see `ALLOWED_ORIGINS`).
  That stops other websites, but not other programs, so the passcode is the real lock.
- Plane data comes from adsb.lol under the Open Database License (ODbL 1.0).
- `/info` looks up the route and make and model at adsbdb.com. It never returns the
  plane's owner, because small planes are often owned by private people.
