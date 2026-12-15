# Sky Spy private beta

How to invite a few Quest owners, and what to send them.

## For the owner: inviting someone

1. Make a passcode just for them, such as three or four random words joined by dashes.
2. In Cloudflare, open the `sky-spy-planes` Worker, then **Settings**, then **Variables and Secrets**.
   Edit `ACCESS_CODES`, add the new passcode after a comma, and press **Deploy**.
3. Send them the message below, with their passcode. Send the passcode privately, never in a public place.
4. To end their access, remove their passcode from `ACCESS_CODES` and deploy again.

Each person shares the free plane feed's daily limit. Check the hand display line
"Shared cache: on" before inviting more than two or three people. If it says
"OFF", every ask counts against the limit, and the feed may say it is busy.

## Message to send

> Here is Sky Spy, a way to see the planes flying over you on a Quest 3.
>
> 1. On the Quest, open the Quest Browser and go to https://tickingtechbomb.github.io/Sky-Spy-Game/
> 2. Under **Find an airport**, type the code of the airport closest to you (like ORD) and pick it.
>    For a closer spot, press **Use my location** instead, or type your latitude and longitude.
> 3. Type your passcode: (their passcode). Press **Save**.
> 4. Stand where you can see out of a window, or go outside. Press **AR** (bottom right).
> 5. Set north: hold a trigger and sweep the dome until the N points north. A phone compass helps.
>    Press **A** when it is right.
> 6. Point at a plane and pull the trigger to see what it is. The left grip opens the settings.
>
> If the view is recentered, the hand display tells you to check north: press the left thumbstick to set it again.
> Sky Spy is for fun and learning only. It is not for navigation or safety decisions.
> Your location stays on your Quest. Plane data comes from adsb.lol (Open Database License).

## What to ask testers

- Did they get from the address to planes in the sky without help? Where did they get stuck?
- Did the planes line up with real ones they could see or hear?
- Was anything hard to read, or too crowded?
- Did the hand display ever say the feed was busy or not answering?
